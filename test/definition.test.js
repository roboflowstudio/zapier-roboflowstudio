'use strict';

/**
 * Checks over the whole app definition (plan 2.7): every trigger, action and search can be set up
 * and tested in the Zap editor, and shows a label for what it returns.
 */
const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const nock = require('nock');
const zapier = require('zapier-platform-core');

const App = require('../index');
const { inputFieldFor, toCell, cellsFrom } = require('../lib/sheets');
const appTester = zapier.createAppTester(App);

const KEY = `rf_live_${'ab12'.repeat(16)}`;
const API = 'https://roboflows.studio';
const authData = { apiKey: KEY };

/** Leaf keys of an object, flattened with "__" as Zapier does. */
const leaves = (obj, prefix = '') =>
  Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === 'object' && !Array.isArray(v) ? leaves(v, `${prefix}${k}__`) : [`${prefix}${k}`],
  );

const all = () => [
  ...Object.values(App.triggers).map((d) => ['trigger', d]),
  ...Object.values(App.creates).map((d) => ['action', d]),
  ...Object.values(App.searches).map((d) => ['search', d]),
];

afterEach(() => {
  assert.ok(nock.isDone(), `unused mocks: ${nock.pendingMocks().join(', ')}`);
  nock.cleanAll();
});

describe('app definition (plan 2.7)', () => {
  it('every trigger, action and search has a label, a description, a perform and a sample', () => {
    const list = all();
    assert.equal(list.length, 13 + 8 + 3); // 12 instant triggers + the hidden sheet list
    for (const [kind, d] of list) {
      const name = `${kind} ${d.key}`;
      assert.ok(d.noun && d.display.label && d.display.description.length >= 20, name);
      assert.equal(typeof d.operation.perform, 'function', name);
      assert.ok(d.operation.sample && typeof d.operation.sample === 'object', name);
    }
  });

  it('every value in a sample has an output label (orders’ and tickets’ own columns come from the sheet)', () => {
    for (const [kind, d] of all()) {
      const labelled = new Set(d.operation.outputFields.filter((f) => typeof f === 'object').map((f) => f.key));
      const missing = leaves(d.operation.sample).filter(
        (k) => !labelled.has(k) && !/^(data__(order|ticket)__(fields|labels)|data)__/.test(k) && !(kind === 'trigger' && k === 'version'),
      );
      assert.deepEqual(missing, [], `${kind} ${d.key}`);
    }
  });

  it('every input field has a label, and fields people map by hand say where the value comes from', () => {
    for (const [kind, d] of all()) {
      for (const f of d.operation.inputFields || []) {
        if (typeof f === 'function') continue;
        assert.ok(f.key && f.label, `${kind} ${d.key}`);
        if (/id$|number$|_per$/.test(f.key)) assert.ok(f.helpText, `${kind} ${d.key}.${f.key} needs help text`);
      }
    }
  });

  it('every action and search shows a label for the time fields it returns as a date', () => {
    for (const [kind, d] of all()) {
      for (const f of d.operation.outputFields.filter((x) => typeof x === 'object' && /_at$/.test(x.key))) {
        assert.equal(f.type, 'datetime', `${kind} ${d.key}.${f.key}`);
      }
    }
  });
});

describe('column fields and values', () => {
  it('turns every column type into the right Zapier field', () => {
    assert.deepEqual(inputFieldFor({ key: 'notes', name: 'Notes', type: 'long_text' }), { key: 'notes', label: 'Notes', required: false, type: 'text' });
    assert.equal(inputFieldFor({ key: 'due', type: 'date' }).helpText.includes('2026-12-31'), true);
    assert.equal(inputFieldFor({ key: 'size', type: 'select', options: [] }).choices, undefined);
    assert.equal(inputFieldFor({ key: 'phone', type: 'phone' }).type, 'string');
    assert.equal(inputFieldFor({ key: 'qty', type: 'number' }, { key: 'field__qty', required: true }).required, true);
  });

  it('leaves values it cannot read for RoboFlow to explain', () => {
    assert.equal(toCell({ type: 'checkbox' }, 'maybe'), 'maybe');
    assert.equal(toCell({ type: 'checkbox' }, true), true);
    assert.equal(toCell({ type: 'number' }, 5), 5);
    assert.deepEqual(cellsFrom({ field__a: ' x ', other: 'y', field__b: null }, [{ key: 'a', type: 'text' }]), { a: 'x' });
  });

  it('Create or Update Sheet Rows asks for rows when none were mapped', async () => {
    nock(API).get('/api/engine/v1/sheets').reply(200, { sheets: [{ slug: 'catalog', bulk_writable: true, columns: [{ key: 'name', type: 'text' }] }] });
    await assert.rejects(
      appTester(App.creates.upsert_sheet_rows.operation.perform, { authData, inputData: { sheet: 'catalog', key: 'name', rows: 'Tea' } }),
      (e) => JSON.parse(e.message).code === 'INVALID_ROWS',
    );
  });

  it('a sheet that is gone is named, and its fields stay empty', async () => {
    nock(API).get('/api/engine/v1/sheets').times(2).reply(200, { sheets: [] });
    assert.deepEqual(await appTester(App.creates.upsert_sheet_rows.operation.inputFields[1], { authData, inputData: { sheet: 'gone' } }), []);
    await assert.rejects(
      appTester(App.creates.upsert_sheet_rows.operation.perform, { authData, inputData: { sheet: 'gone', key: 'name', rows: [{ name: 'x' }] } }),
      (e) => JSON.parse(e.message).code === 'SHEET_NOT_FOUND',
    );
  });

  it('a found order still opens when its column names cannot be loaded', async () => {
    nock(API).get('/api/engine/v1/sheets').reply(503, { error: 'UNAVAILABLE', message: 'Please try again in a moment.' });
    const labels = App.searches.find_order.operation.outputFields.find((f) => typeof f === 'function');
    assert.deepEqual(await appTester(labels, { authData }), []);
  });
});

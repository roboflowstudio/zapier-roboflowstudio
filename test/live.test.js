'use strict';

/**
 * Calls the real RoboFlow API with a test project's key. Never runs in CI or by default:
 *   npm run test:live   (reads ROBOFLOW_API_KEY from the local, git-ignored .env)
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zapier = require('zapier-platform-core');

const App = require('../index');
const appTester = zapier.createAppTester(App);

const readKey = () => {
  if (process.env.ROBOFLOW_API_KEY) return process.env.ROBOFLOW_API_KEY.trim();
  const file = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(file)) return '';
  const line = fs.readFileSync(file, 'utf8').split('\n').find((l) => l.startsWith('ROBOFLOW_API_KEY='));
  return line ? line.slice('ROBOFLOW_API_KEY='.length).trim() : '';
};

const live = process.env.LIVE === '1';
const key = live ? readKey() : '';

describe('live: RoboFlow test project', { skip: !live && 'set LIVE=1 (npm run test:live)' }, () => {
  it('has a key in .env', () => assert.match(key, /^rf_live_[0-9a-f]+$/));

  it('signs in and labels the connection with the project name', async () => {
    const result = await appTester(App.authentication.test, { authData: { apiKey: key } });
    assert.equal(typeof result.project.name, 'string');
    assert.ok(result.project.name.length > 0);
    console.log(`  connection label: ${result.project.name}`);
  });

  it('refuses a key that does not exist and asks to reconnect', async () => {
    await assert.rejects(
      appTester(App.authentication.test, { authData: { apiKey: `rf_live_${'0'.repeat(64)}` } }),
      (error) => error.name === 'ExpiredAuthError' && /not valid or was revoked/.test(error.message),
    );
  });

  it('turns a Zap on and off: adds and removes a Zapier webhook, and loads a sample', async () => {
    const op = App.triggers.credits_low.operation; // a rare event, so nothing is sent while the test runs
    const authData = { apiKey: key };
    const targetUrl = 'https://hooks.zapier.com/hooks/standard/000000/roboflow-live-test/';
    const sub = await appTester(op.performSubscribe, { authData, targetUrl });
    try {
      assert.match(sub.id, /^[0-9a-f-]{36}$/);
      assert.ok(sub.signing_secret.length > 20);
      const [sample] = await appTester(op.performList, { authData });
      assert.equal(sample.type, 'credits.low');
      console.log(`  sample: ${sample.type} (${sample.id.startsWith('00000000-') ? 'built' : 'recent'})`);
    } finally {
      assert.deepEqual(await appTester(op.performUnsubscribe, { authData, subscribeData: sub }), {});
    }
    // removing it again is fine (already gone)
    assert.deepEqual(await appTester(op.performUnsubscribe, { authData, subscribeData: sub }), {});
  });

  // Actions, checked without changing anything in the project and without messaging anyone
  it('loads order fields and the sheet list from the project', async () => {
    const authData = { apiKey: key };
    const fields = await appTester(App.creates.create_order.operation.inputFields[1], { authData, inputData: {} });
    assert.ok(fields.some((f) => f.key === 'status'));
    assert.ok(!fields.some((f) => f.key === 'field__order_number' || f.key === 'field__platform'));
    const sheets = await appTester(App.triggers.sheet_list.operation.perform, { authData });
    assert.ok(sheets.length > 0 && !sheets.some((s) => s.id === 'orders'));
    console.log(`  order fields: ${fields.length}, writable sheets: ${sheets.map((s) => s.id).join(', ')}`);
  });

  it('updates sheet rows only when they match: an unmatched row is reported, nothing is added', async () => {
    const authData = { apiKey: key };
    const [sheet] = await appTester(App.triggers.sheet_list.operation.perform, { authData });
    const [keyField] = await appTester(App.creates.upsert_sheet_rows.operation.inputFields[1], { authData, inputData: { sheet: sheet.id } });
    const column = Object.keys(keyField.choices)[0];
    const marker = `zapier-live-test-${Date.now()}`;
    const out = await appTester(App.creates.upsert_sheet_rows.operation.perform, {
      authData,
      inputData: { sheet: sheet.id, key: column, create_missing: 'no', rows: [{ [column]: marker }] },
    });
    assert.equal(out.created, 0);
    assert.equal(out.updated, 0);
    assert.equal(out.missing_count, 1);
  });

  it('chat and order actions reach RoboFlow and name a missing chat or order', async () => {
    const authData = { apiKey: key };
    const nobody = '00000000-0000-4000-8000-00000000ffff';
    await assert.rejects(appTester(App.creates.hand_back_chat.operation.perform, { authData, inputData: { conversation_id: nobody } }),
      (e) => JSON.parse(e.message).code === 'CONVERSATION_NOT_FOUND');
    await assert.rejects(appTester(App.creates.update_order.operation.perform, { authData, inputData: { number: 'ZAPIERLIVETEST0', status: 'PENDING' } }),
      (e) => JSON.parse(e.message).code === 'NOT_FOUND');
  });

  it('searches find nothing for an order or chat that is not there, and find a real order', async () => {
    const authData = { apiKey: key };
    assert.deepEqual(await appTester(App.searches.find_order.operation.perform, { authData, inputData: { number: 'ZAPIERLIVETEST0' } }), []);
    assert.deepEqual(
      await appTester(App.searches.find_conversation.operation.perform, { authData, inputData: { conversation_id: '00000000-0000-4000-8000-00000000ffff' } }),
      [],
    );
    // A real order, when the project had one in the last 7 days
    const [sample] = await appTester(App.triggers.new_order.operation.performList, { authData });
    const number = sample?.data?.order?.number;
    if (sample.id.startsWith('00000000-') || !number) {
      console.log('  no recent order: positive Find Order skipped');
      return;
    }
    const [found] = await appTester(App.searches.find_order.operation.perform, { authData, inputData: { number } });
    assert.equal(found.number, number);
    console.log('  Find Order found a recent order');
  });
});

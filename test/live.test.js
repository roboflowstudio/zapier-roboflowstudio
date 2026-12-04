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
});

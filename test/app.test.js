'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const zapier = require('zapier-platform-core');

const App = require('../index');
const pkg = require('../package.json');
const { API_BASE_URL } = require('../lib/constants');

describe('app definition', () => {
  it('uses the package version and the installed platform version', () => {
    assert.equal(App.version, pkg.version);
    assert.equal(App.platformVersion, zapier.version);
    assert.equal(pkg.dependencies['zapier-platform-core'], zapier.version);
  });

  it('can be loaded by Zapier’s app tester', () => {
    assert.equal(typeof zapier.createAppTester(App), 'function');
  });

  it('has zapier-platform-core as its only runtime dependency', () => {
    assert.deepEqual(Object.keys(pkg.dependencies), ['zapier-platform-core']);
  });

  it('calls only RoboFlow’s public https API', () => {
    const url = new URL(API_BASE_URL);
    assert.equal(url.protocol, 'https:');
    assert.equal(url.hostname, 'roboflows.studio');
    assert.equal(url.pathname, '/api/engine/v1');
  });
});

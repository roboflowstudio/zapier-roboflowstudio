'use strict';

/**
 * The RoboFlow Studio app for Zapier.
 *
 * Sign-in with an API key, instant triggers (RoboFlow's signed webhooks) and actions come in the
 * next steps of the plan; this file lists them so Zapier can find them.
 */
module.exports = {
  version: require('./package.json').version,
  platformVersion: require('zapier-platform-core').version,

  triggers: {},
  searches: {},
  creates: {},
  resources: {},
};

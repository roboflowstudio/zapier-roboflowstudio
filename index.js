'use strict';

const authentication = require('./authentication');
const { addApiKey, handleErrors } = require('./lib/http');
const triggers = require('./triggers');

/**
 * The RoboFlow Studio app for Zapier.
 *
 * Users connect with a RoboFlow API key (authentication.js). Instant triggers (triggers/) start Zaps
 * from RoboFlow's signed webhooks. Actions come in the next step of the plan.
 */
module.exports = {
  version: require('./package.json').version,
  platformVersion: require('zapier-platform-core').version,

  authentication,
  flags: { cleanInputData: false }, // pass input values as typed; RoboFlow checks them itself
  beforeRequest: [addApiKey],
  afterResponse: [handleErrors],

  triggers,
  searches: {},
  creates: {},
  resources: {},
};

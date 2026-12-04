'use strict';

const authentication = require('./authentication');
const { addApiKey, handleErrors } = require('./lib/http');

/**
 * The RoboFlow Studio app for Zapier.
 *
 * Users connect with a RoboFlow API key (authentication.js). Instant triggers (RoboFlow's signed
 * webhooks) and actions come in the next steps of the plan.
 */
module.exports = {
  version: require('./package.json').version,
  platformVersion: require('zapier-platform-core').version,

  authentication,
  beforeRequest: [addApiKey],
  afterResponse: [handleErrors],

  triggers: {},
  searches: {},
  creates: {},
  resources: {},
};

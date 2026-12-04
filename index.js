'use strict';

const authentication = require('./authentication');
const { addApiKey, handleErrors } = require('./lib/http');
const triggers = require('./triggers');
const creates = require('./creates');
const searches = require('./searches');
const searchOrCreates = require('./searchOrCreates');

/**
 * The RoboFlow Studio app for Zapier.
 *
 * Users connect with a RoboFlow API key (authentication.js). Instant triggers (triggers/) start Zaps
 * from RoboFlow's signed webhooks. Actions (creates/) send messages, hand chats over and
 * write orders, tickets and sheet rows. Searches (searches/) find an order, ticket
 * or chat, and pair with the creates as "find or create".
 */
module.exports = {
  version: require('./package.json').version,
  platformVersion: require('zapier-platform-core').version,

  authentication,
  flags: { cleanInputData: false }, // pass input values as typed; RoboFlow checks them itself
  beforeRequest: [addApiKey],
  afterResponse: [handleErrors],

  triggers,
  searches,
  searchOrCreates,
  creates,
  resources: {},
};

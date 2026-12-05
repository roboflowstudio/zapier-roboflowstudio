'use strict';

const crypto = require('node:crypto');

/**
 * Repeat protection for actions that create something (a message, an order, a ticket).
 *
 * The user maps the trigger's Event ID into "Run Once Per". RoboFlow keeps each Idempotency-Key for
 * 24 hours and answers a repeat with the first result instead of acting again, so a Zapier replay of
 * the same step changes nothing. Zapier gives no run ID of its own to use instead.
 *
 * The key is a hash of the action, the mapped value and the request body: a replay sends the same
 * key, while two different steps on the same event (another chat, text or order) never share one.
 */
const RUN_ONCE_FIELD = {
  key: 'run_once_per',
  label: 'Run Once Per',
  type: 'string',
  required: false,
  helpText:
    'Optional, recommended. Map **Event ID** from the RoboFlow trigger. If Zapier runs this step again for the same event ' +
    '(for example a replay), RoboFlow does not do it twice and gives back the first result. Kept for 24 hours.',
};

/** Headers for one call: an Idempotency-Key when "Run Once Per" is filled, none otherwise. */
const onceHeaders = (bundle, action, body) => {
  const value = String(bundle.inputData?.run_once_per ?? '').trim();
  if (!value) return {};
  const digest = crypto.createHash('sha256').update(JSON.stringify([action, value, body ?? null])).digest('hex').slice(0, 40);
  return { 'Idempotency-Key': `zapier:${action}:${digest}` };
};

module.exports = { RUN_ONCE_FIELD, onceHeaders };

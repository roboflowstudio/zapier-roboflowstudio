'use strict';

const { apiUrl } = require('./http');

/**
 * Loop guard (owner decision 2026-12-05: forced, no switch). A trigger never starts from something its
 * own connection made, so a Zap such as "New Order → Create Order" cannot start itself again.
 *
 * RoboFlow marks what an API key makes: orders and tickets get Platform "API" and Handled By = the
 * key's name (a status change sets Handled By too), and messages get sender "api" with the key's name.
 * The trigger compares that with its own connection's key name, saved when the Zap is turned on.
 *
 * - New Order / New Ticket: skipped when made by this connection.
 * - Updated Order / Updated Ticket: skipped when this connection changed the status (Handled By is
 *   this key and the update changed Status or Handled By). Edits by your team still start the Zap.
 * - New Reply Sent: skipped when this connection sent the message.
 */

const norm = (v) => (typeof v === 'string' ? v.trim() : '');

/** The connection's key name (GET /v1/me). */
const loadKeyName = async (z) => {
  const response = await z.request({ url: apiUrl('/me') });
  return norm(response.data?.key?.name);
};

/** True when this event was made by the connection whose key is called `keyName`. */
const madeByConnection = (envelope, keyName) => {
  const name = norm(keyName);
  if (!name || !envelope || typeof envelope !== 'object') return false;
  const data = envelope.data || {};
  const [kind, action] = String(envelope.type || '').split('.');

  if ((kind === 'order' || kind === 'ticket') && (action === 'created' || action === 'updated')) {
    const fields = data[kind]?.fields || {};
    if (norm(fields.handled_by) !== name) return false;
    if (action === 'created') return norm(fields.platform).toUpperCase() === 'API';
    const changed = Array.isArray(data.changed) ? data.changed : [];
    return changed.includes('status') || changed.includes('handled_by');
  }
  if (envelope.type === 'message.sent') {
    return norm(data.message?.sender) === 'api' && norm(data.message?.staff_name) === name;
  }
  return false;
};

/** Event types the guard looks at; others never need the key name. */
const GUARDED_TYPES = new Set(['order.created', 'order.updated', 'ticket.created', 'ticket.updated', 'message.sent']);

module.exports = { loadKeyName, madeByConnection, GUARDED_TYPES };

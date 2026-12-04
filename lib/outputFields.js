'use strict';

const { apiUrl } = require('./http');

/** Labels for what each event delivers. Zapier flattens nested keys with "__". */
const ENVELOPE = [
  { key: 'id', label: 'Event ID' },
  { key: 'type', label: 'Event Type' },
  { key: 'created_at', label: 'Event Time', type: 'datetime' },
  { key: 'project_id', label: 'Project ID' },
];

const CONTACT = [
  { key: 'data__contact__external_id', label: 'Customer ID (phone number on WhatsApp)' },
  { key: 'data__contact__name', label: 'Customer Name' },
  { key: 'data__contact__handle', label: 'Customer Username' },
];

const recordFields = (kind, updated) => {
  const Kind = kind === 'order' ? 'Order' : 'Ticket';
  const p = `data__${kind}__`;
  return [
    { key: `${p}id`, label: `${Kind} ID` },
    { key: `${p}number`, label: `${Kind} Number` },
    { key: `${p}status`, label: 'Status' },
    { key: `${p}conversation_id`, label: 'Chat ID' },
    { key: `${p}archived`, label: 'Archived', type: 'boolean' },
    { key: `${p}created_at`, label: 'Created At', type: 'datetime' },
    { key: `${p}updated_at`, label: 'Updated At', type: 'datetime' },
    ...(updated ? [{ key: 'data__changed', label: 'Changed Columns', list: true }] : []),
  ];
};

const MESSAGE = [
  { key: 'data__message__id', label: 'Message ID' },
  { key: 'data__message__conversation_id', label: 'Chat ID' },
  { key: 'data__message__channel', label: 'Channel' },
  { key: 'data__message__sender', label: 'Sent By (customer, ai, staff or api)' },
  { key: 'data__message__staff_name', label: 'Staff Name' },
  { key: 'data__message__content_type', label: 'Content Type' },
  { key: 'data__message__text', label: 'Message Text' },
  { key: 'data__message__has_media', label: 'Has Media', type: 'boolean' },
  { key: 'data__message__is_reaction', label: 'Is Reaction', type: 'boolean' },
  { key: 'data__message__created_at', label: 'Sent At', type: 'datetime' },
];

const CONVERSATION = [
  { key: 'data__conversation__id', label: 'Chat ID' },
  { key: 'data__conversation__channel', label: 'Channel' },
  { key: 'data__conversation__interaction', label: 'Chat Type' },
  { key: 'data__conversation__mode', label: 'Mode' },
  { key: 'data__conversation__previous_mode', label: 'Previous Mode' },
  { key: 'data__conversation__takeover_expires_at', label: 'AI Resumes At', type: 'datetime' },
];

const CREDITS = [
  { key: 'data__kind', label: 'Alert (wallet_low, wallet_empty or project_stopped)' },
  { key: 'data__available', label: 'Credits Available', type: 'number' },
  { key: 'data__monthly', label: 'Monthly Credits', type: 'number' },
  { key: 'data__project_can_reply', label: 'AI Can Still Reply', type: 'boolean' },
];

/** The project's own column names for its orders or tickets sheet (GET /v1/sheets). */
const sheetColumns = (kind) => async (z) => {
  try {
    const response = await z.request({ url: apiUrl('/sheets') });
    const slug = kind === 'order' ? 'orders' : 'tickets';
    const sheet = (response.data?.sheets || []).find((s) => s.slug === slug);
    return (sheet?.columns || [])
      .filter((c) => typeof c.key === 'string' && c.key)
      .map((c) => ({ key: `data__${kind}__fields__${c.key}`, label: String(c.name || c.key) }));
  } catch {
    return []; // labels are a convenience: never block the Zap editor
  }
};

/** Output fields for an event type: fixed ones plus, for orders and tickets, the project's columns. */
const outputFieldsFor = (type) => {
  if (type.startsWith('order.') || type.startsWith('ticket.')) {
    const kind = type.split('.')[0];
    return [...ENVELOPE, ...recordFields(kind, type.endsWith('.updated')), sheetColumns(kind)];
  }
  if (type.startsWith('conversation.')) return [...ENVELOPE, ...CONVERSATION, ...CONTACT];
  if (type === 'credits.low') return [...ENVELOPE, ...CREDITS];
  const extra = type === 'message.reply_needed' ? [{ key: 'data__conversation__mode', label: 'Chat Mode' }] : [];
  return [...ENVELOPE, ...MESSAGE, ...CONTACT, ...extra];
};

module.exports = { outputFieldsFor };

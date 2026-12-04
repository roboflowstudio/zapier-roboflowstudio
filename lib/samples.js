'use strict';

/**
 * Made-up events in the exact shape RoboFlow delivers (envelope v1). Zapier shows them when a
 * project has no recent event and uses them in its review; RoboFlow's own sample route
 * (GET /v1/webhooks/sample) is tried first. Synthetic values only.
 */
const STAMP = '2026-01-15T10:30:00.000Z';
const PROJECT_ID = '00000000-0000-4000-8000-0000000000aa';
const CHAT_ID = '00000000-0000-4000-8000-000000000002';

const contact = (channel) => ({
  external_id: channel === 'whatsapp' ? '15550000000' : '1000000000000000',
  name: 'Sample Customer',
  handle: channel === 'whatsapp' ? null : 'sample.customer',
});

const record = (kind, updated) => {
  const number = `${kind === 'order' ? 'O' : 'T'}SMPL202601150001`;
  const fields =
    kind === 'order'
      ? { order_number: number, customer_name: 'Sample Customer', phone: '15550000000', items: 'Sample item x 1', total: '10', status: 'PENDING' }
      : { ticket_number: number, customer_name: 'Sample Customer', phone: '15550000000', subject: 'Sample question', status: 'OPEN' };
  const labels =
    kind === 'order'
      ? { order_number: 'Order Number', customer_name: 'Customer Name', phone: 'Phone', items: 'Items', total: 'Total', status: 'Status' }
      : { ticket_number: 'Ticket Number', customer_name: 'Customer Name', phone: 'Phone', subject: 'Subject', status: 'Status' };
  const data = {
    [kind]: {
      id: '00000000-0000-4000-8000-000000000001',
      number,
      status: fields.status,
      conversation_id: CHAT_ID,
      fields,
      labels,
      archived: false,
      created_at: STAMP,
      updated_at: STAMP,
    },
  };
  if (updated) data.changed = ['status'];
  return data;
};

const message = (type) => {
  const comment = type === 'comment.received';
  const sent = type === 'message.sent';
  const channel = comment ? 'instagram' : 'whatsapp';
  const data = {
    message: {
      id: '00000000-0000-4000-8000-000000000003',
      conversation_id: CHAT_ID,
      channel,
      sender: sent ? 'staff' : 'customer',
      ...(sent ? { staff_name: 'Sample Staff' } : {}),
      content_type: 'text',
      text: sent ? 'Your order is on its way.' : comment ? 'How much is this?' : 'Hi, is this still available?',
      has_media: false,
      is_reaction: false,
      created_at: STAMP,
    },
    contact: contact(channel),
  };
  if (type === 'message.reply_needed') data.conversation = { id: CHAT_ID, channel, mode: 'ai_active' };
  return data;
};

const MODES = {
  'conversation.taken_over': ['human_takeover', 'ai_active'],
  'conversation.handed_back': ['ai_active', 'human_takeover'],
  'conversation.bot_flagged': ['blocked_bot', 'ai_active'],
};

const conversation = (type) => {
  const [mode, previous] = MODES[type];
  return {
    conversation: {
      id: CHAT_ID,
      channel: 'whatsapp',
      interaction: 'chat',
      mode,
      previous_mode: previous,
      ...(mode === 'human_takeover' ? { takeover_expires_at: '2026-01-15T11:30:00.000Z' } : {}),
    },
    contact: contact('whatsapp'),
  };
};

/** One made-up envelope of `type`. */
const sampleEvent = (type) => {
  let data;
  if (type.startsWith('order.') || type.startsWith('ticket.')) data = record(type.split('.')[0], type.endsWith('.updated'));
  else if (type.startsWith('conversation.')) data = conversation(type);
  else if (type === 'credits.low') data = { kind: 'wallet_low', available: 120, monthly: 1000, project_can_reply: true };
  else data = message(type);
  return { id: '00000000-0000-4000-8000-000000000000', type, version: 1, created_at: STAMP, project_id: PROJECT_ID, data };
};

module.exports = { sampleEvent };

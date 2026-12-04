'use strict';

const { apiUrl, readProblem, throwProblem } = require('../lib/http');
const { loadSheet } = require('../lib/sheets');
const { KINDS, recordSample, recordOutput } = require('../creates/records');

/** RoboFlow's "no such …" answers; a search then finds nothing instead of failing the Zap. */
const NOT_FOUND = new Set(['NOT_FOUND', 'CONVERSATION_NOT_FOUND']);

/** GET one thing; [] when RoboFlow has no such thing, its own error otherwise. */
const findOne = async (z, path) => {
  const response = await z.request({ url: apiUrl(path), skipThrowForStatus: true });
  if (response.status === 404 && NOT_FOUND.has(readProblem(response).code)) return [];
  if (response.status >= 400) return throwProblem(response, z);
  return response.data && typeof response.data === 'object' ? [response.data] : [];
};

/** The project's own column names for the record's `data` (flattened by Zapier with "__"). */
const columnLabels = (kind) => async (z) => {
  try {
    const sheet = await loadSheet(z, KINDS[kind].slug);
    return (sheet?.columns || []).map((c) => ({ key: `data__${c.key}`, label: String(c.name || c.key) }));
  } catch {
    return []; // labels are a convenience: never block the Zap editor
  }
};

const findRecord = (kind) => {
  const { Noun, path } = KINDS[kind];
  return {
    key: `find_${kind}`,
    noun: Noun,
    display: {
      label: `Find ${Noun}`,
      description: `Finds a ${kind} by its number, with its status and all its columns.`,
    },
    operation: {
      inputFields: [
        { key: 'number', label: `${Noun} Number`, type: 'string', required: true, helpText: `The ${kind} number, as shown in RoboFlow Studio.` },
      ],
      perform: (z, bundle) => {
        const number = String(bundle.inputData.number ?? '').trim();
        if (!number) return [];
        return findOne(z, `${path}/${encodeURIComponent(number)}`);
      },
      sample: recordSample(kind),
      outputFields: [...recordOutput(kind), columnLabels(kind)],
    },
  };
};

const findConversation = {
  key: 'find_conversation',
  noun: 'Chat',
  display: {
    label: 'Find Chat',
    description: 'Finds a chat by its ID, with the customer, the channel and whether the AI or your team runs it.',
  },
  operation: {
    inputFields: [
      {
        key: 'conversation_id',
        label: 'Chat ID',
        type: 'string',
        required: true,
        helpText: 'Map **Chat ID** from a RoboFlow trigger, such as New Order.',
      },
    ],
    perform: (z, bundle) => {
      const id = String(bundle.inputData.conversation_id ?? '').trim();
      if (!id) return [];
      return findOne(z, `/conversations/${encodeURIComponent(id)}`);
    },
    sample: {
      id: '00000000-0000-4000-8000-000000000002',
      channel: 'whatsapp',
      type: 'chat',
      contact: { id: '15550000000', name: 'Sample Customer' },
      mode: 'ai_active',
      takeover_expires_at: null,
      last_message_at: '2026-01-15T10:30:00.000Z',
      unread_count: 0,
      created_at: '2026-01-15T10:00:00.000Z',
    },
    outputFields: [
      { key: 'id', label: 'Chat ID' },
      { key: 'channel', label: 'Channel' },
      { key: 'type', label: 'Chat Type' },
      { key: 'contact__id', label: 'Customer ID (phone number on WhatsApp)' },
      { key: 'contact__name', label: 'Customer Name' },
      { key: 'mode', label: 'Mode (ai_active, human_takeover or blocked_bot)' },
      { key: 'takeover_expires_at', label: 'AI Resumes At', type: 'datetime' },
      { key: 'last_message_at', label: 'Last Message At', type: 'datetime' },
      { key: 'unread_count', label: 'Unread Messages', type: 'integer' },
      { key: 'created_at', label: 'Started At', type: 'datetime' },
    ],
  },
};

const findOrder = findRecord('order');
const findTicket = findRecord('ticket');

module.exports = Object.fromEntries([findOrder, findTicket, findConversation].map((s) => [s.key, s]));

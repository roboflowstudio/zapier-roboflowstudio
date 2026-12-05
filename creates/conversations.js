'use strict';

const { apiUrl } = require('../lib/http');
const { RUN_ONCE_FIELD, onceHeaders } = require('../lib/once');

const STAMP = '2026-01-15T10:30:00.000Z';
const CHAT_ID = '00000000-0000-4000-8000-000000000002';
const MAX_TEXT_LENGTH = 4096; // RoboFlow's limit for one message
const MAX_TAKEOVER_MINUTES = 1440;

const conversationField = {
  key: 'conversation_id',
  label: 'Chat ID',
  type: 'string',
  required: true,
  helpText: 'The chat to act on. Map **Chat ID** from a RoboFlow trigger, such as New Customer Message.',
};

const chatPath = (bundle, action) => {
  const id = String(bundle.inputData.conversation_id || '').trim();
  return apiUrl(`/conversations/${encodeURIComponent(id)}/${action}`);
};

const sendMessage = {
  key: 'send_message',
  noun: 'Message',
  display: {
    label: 'Send Message',
    description: 'Sends a text message to the customer in a chat, as your team. The AI keeps running.',
  },
  operation: {
    inputFields: [
      conversationField,
      { key: 'text', label: 'Message', type: 'text', required: true, helpText: `Up to ${MAX_TEXT_LENGTH} characters. Text only.` },
      RUN_ONCE_FIELD,
    ],
    perform: async (z, bundle) => {
      const text = String(bundle.inputData.text ?? '');
      if (text.length > MAX_TEXT_LENGTH) {
        throw new z.errors.Error(`The message is limited to ${MAX_TEXT_LENGTH} characters.`, 'INVALID_MESSAGE', 400);
      }
      const url = chatPath(bundle, 'messages');
      const body = { text };
      const response = await z.request({ url, method: 'POST', body, headers: onceHeaders(bundle, 'send_message', [url, body]) });
      return response.data;
    },
    sample: { status: 'queued', message_id: '00000000-0000-4000-8000-000000000003', created_at: STAMP, conversation_id: CHAT_ID },
    outputFields: [
      { key: 'status', label: 'Status' },
      { key: 'message_id', label: 'Message ID' },
      { key: 'created_at', label: 'Sent At', type: 'datetime' },
      { key: 'conversation_id', label: 'Chat ID' },
    ],
  },
};

const takeOverChat = {
  key: 'take_over_chat',
  noun: 'Chat',
  display: {
    label: 'Take Over Chat',
    description: 'Pauses the AI in a chat so your team can reply. The AI resumes after the time you set.',
  },
  operation: {
    inputFields: [
      conversationField,
      {
        key: 'minutes',
        label: 'Minutes',
        type: 'integer',
        required: false,
        helpText: `How long the AI stays paused, from 5 to ${MAX_TAKEOVER_MINUTES} minutes. Leave empty for the project's own setting.`,
      },
    ],
    perform: async (z, bundle) => {
      const body = {};
      const raw = bundle.inputData.minutes;
      if (raw !== undefined && raw !== null && String(raw).trim() !== '') {
        const minutes = Number(raw);
        if (!Number.isInteger(minutes) || minutes < 5 || minutes > MAX_TAKEOVER_MINUTES) {
          throw new z.errors.Error(`Minutes must be a whole number from 5 to ${MAX_TAKEOVER_MINUTES}.`, 'INVALID_MINUTES', 400);
        }
        body.minutes = minutes;
      }
      const response = await z.request({ url: chatPath(bundle, 'takeover'), method: 'POST', body });
      return response.data;
    },
    sample: { conversation_id: CHAT_ID, mode: 'human_takeover', timeout_minutes: 60, expires_at: '2026-01-15T11:30:00.000Z' },
    outputFields: [
      { key: 'conversation_id', label: 'Chat ID' },
      { key: 'mode', label: 'Mode' },
      { key: 'timeout_minutes', label: 'Paused For (minutes)', type: 'integer' },
      { key: 'expires_at', label: 'AI Resumes At', type: 'datetime' },
    ],
  },
};

const handBackChat = {
  key: 'hand_back_chat',
  noun: 'Chat',
  display: {
    label: 'Hand Back Chat',
    description: 'Gives a chat back to the AI. A chat the AI already runs stays as it is.',
  },
  operation: {
    inputFields: [conversationField],
    perform: async (z, bundle) => {
      const response = await z.request({ url: chatPath(bundle, 'handback'), method: 'POST', body: {} });
      return response.data;
    },
    sample: { conversation_id: CHAT_ID, mode: 'ai_active', unchanged: false },
    outputFields: [
      { key: 'conversation_id', label: 'Chat ID' },
      { key: 'mode', label: 'Mode' },
      { key: 'unchanged', label: 'Was Already With the AI', type: 'boolean' },
    ],
  },
};

module.exports = { sendMessage, takeOverChat, handBackChat, MAX_TEXT_LENGTH, MAX_TAKEOVER_MINUTES };

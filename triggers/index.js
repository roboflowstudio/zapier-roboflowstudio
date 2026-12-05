'use strict';

const { makeHookTrigger } = require('../lib/hookTrigger');

/** One instant trigger per RoboFlow event (RoboFlow docs §4, Event Types). */
const TRIGGERS = [
  { key: 'new_order', event: 'order.created', noun: 'Order', label: 'New Order',
    description: 'Triggers when a new order is created in RoboFlow Studio, by the AI, your team or the API. Orders this connection makes itself never start it, so a Zap cannot loop.' },
  { key: 'updated_order', event: 'order.updated', noun: 'Order', label: 'Updated Order',
    description: 'Triggers when an order is changed (for example its status) or archived. A status change made by this connection itself never starts it, so a Zap cannot loop.' },
  { key: 'new_ticket', event: 'ticket.created', noun: 'Ticket', label: 'New Ticket',
    description: 'Triggers when a new support ticket is created. Tickets this connection makes itself never start it, so a Zap cannot loop.' },
  { key: 'updated_ticket', event: 'ticket.updated', noun: 'Ticket', label: 'Updated Ticket',
    description: 'Triggers when a ticket is changed (for example its status) or archived. A status change made by this connection itself never starts it, so a Zap cannot loop.' },
  { key: 'new_customer_message', event: 'message.received', noun: 'Message', label: 'New Customer Message',
    description: 'Triggers when a customer sends a message in a chat on WhatsApp, Instagram, Facebook or Telegram.' },
  { key: 'new_reply_sent', event: 'message.sent', noun: 'Message', label: 'New Reply Sent',
    description: 'Triggers when the AI, your team or the API replies in a chat. Messages this connection sends itself never start it, so a Zap cannot loop.' },
  { key: 'customer_reply_needed', event: 'message.reply_needed', noun: 'Message', label: 'Customer Reply Needed',
    description: 'Triggers when a customer waits for a reply that your own system gives instead of the AI. Developer plan; one per project.' },
  { key: 'chat_taken_over', event: 'conversation.taken_over', noun: 'Chat', label: 'Chat Taken Over',
    description: 'Triggers when a team member takes over a chat and the AI pauses.' },
  { key: 'chat_handed_back', event: 'conversation.handed_back', noun: 'Chat', label: 'Chat Handed Back',
    description: 'Triggers when a chat goes back to the AI.' },
  { key: 'bot_flagged', event: 'conversation.bot_flagged', noun: 'Chat', label: 'Bot Flagged',
    description: 'Triggers when RoboFlow Studio finds that another bot is writing in a chat and pauses the AI.' },
  { key: 'new_comment', event: 'comment.received', noun: 'Comment', label: 'New Comment',
    description: 'Triggers when someone comments on your Instagram or Facebook posts.' },
  { key: 'credits_low', event: 'credits.low', noun: 'Credit Alert', label: 'Credits Low',
    description: 'Triggers when the AI credits run low or run out, or the AI stops replying for lack of credits.' },
].map(makeHookTrigger);

module.exports = Object.fromEntries([...TRIGGERS, require('./sheetList')].map((t) => [t.key, t]));

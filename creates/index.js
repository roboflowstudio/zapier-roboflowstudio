'use strict';

const { sendMessage, takeOverChat, handBackChat } = require('./conversations');
const { createOrder, updateOrder, createTicket, updateTicket } = require('./records');
const { createOrUpdateSheetRows } = require('./sheetRows');

const CREATES = [sendMessage, takeOverChat, handBackChat, createOrder, updateOrder, createTicket, updateTicket, createOrUpdateSheetRows];

module.exports = Object.fromEntries(CREATES.map((c) => [c.key, c]));

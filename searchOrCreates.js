'use strict';

/**
 * "Find or create": look the order or ticket up by number, and create it when it is not there.
 * Zapier keys each pair by its search's key.
 */
module.exports = {
  find_order: {
    key: 'find_order',
    display: { label: 'Find or Create Order', description: 'Finds an order by its number, or creates one when there is none.' },
    search: 'find_order',
    create: 'create_order',
  },
  find_ticket: {
    key: 'find_ticket',
    display: { label: 'Find or Create Ticket', description: 'Finds a ticket by its number, or creates one when there is none.' },
    search: 'find_ticket',
    create: 'create_ticket',
  },
};

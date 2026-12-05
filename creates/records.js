'use strict';

const { apiUrl } = require('../lib/http');
const { RUN_ONCE_FIELD, onceHeaders } = require('../lib/once');
const { RECORD_RESERVED, FIELD_PREFIX, loadSheet, inputFieldFor, optionChoices, cellsFrom } = require('../lib/sheets');

const STAMP = '2026-01-15T10:30:00.000Z';

const KINDS = {
  order: { slug: 'orders', path: '/orders', Noun: 'Order', numberKey: 'order_number', sampleNumber: 'OSMPL202601150001', sampleStatus: 'PENDING' },
  ticket: { slug: 'tickets', path: '/tickets', Noun: 'Ticket', numberKey: 'ticket_number', sampleNumber: 'TSMPL202601150001', sampleStatus: 'OPEN' },
};

/** The project's own columns as input fields (required ones only when creating). */
const columnFields = (kind, creating) => async (z) => {
  const sheet = await loadSheet(z, KINDS[kind].slug);
  if (!sheet) return [];
  const fields = [];
  const status = sheet.columns.find((c) => c.key === 'status');
  fields.push({
    key: 'status',
    label: 'Status',
    type: 'string',
    required: false,
    ...(status && optionChoices(status) ? { choices: optionChoices(status) } : {}),
    helpText: creating ? 'Leave empty for the sheet\'s first status.' : 'Leave empty to keep the current status.',
  });
  for (const col of sheet.columns) {
    if (col.read_only || RECORD_RESERVED.has(col.key)) continue;
    fields.push(inputFieldFor(col, { key: `${FIELD_PREFIX}${col.key}`, required: creating && col.required === true }));
  }
  return fields;
};

const recordSample = (kind) => {
  const k = KINDS[kind];
  return {
    id: '00000000-0000-4000-8000-000000000001',
    number: k.sampleNumber,
    status: k.sampleStatus,
    conversation_id: '00000000-0000-4000-8000-000000000002',
    data: { [k.numberKey]: k.sampleNumber, status: k.sampleStatus, platform: 'API', handled_by: 'Zapier' },
    created_at: STAMP,
    updated_at: STAMP,
  };
};

const recordOutput = (kind) => {
  const { Noun } = KINDS[kind];
  return [
    { key: 'id', label: `${Noun} ID` },
    { key: 'number', label: `${Noun} Number` },
    { key: 'status', label: 'Status' },
    { key: 'conversation_id', label: 'Chat ID' },
    { key: 'created_at', label: 'Created At', type: 'datetime' },
    { key: 'updated_at', label: 'Updated At', type: 'datetime' },
  ];
};

const bodyFrom = async (z, bundle, kind) => {
  const sheet = await loadSheet(z, KINDS[kind].slug);
  const body = {};
  const data = cellsFrom(bundle.inputData, sheet?.columns || []);
  if (Object.keys(data).length > 0) body.data = data;
  const status = String(bundle.inputData.status ?? '').trim();
  if (status) body.status = status;
  return body;
};

const createRecord = (kind) => {
  const { Noun, path } = KINDS[kind];
  return {
    key: `create_${kind}`,
    noun: Noun,
    display: {
      label: `Create ${Noun}`,
      description: `Creates a ${kind} in RoboFlow Studio with your sheet's own columns. It shows Platform API and the key's name as Handled By.`,
    },
    operation: {
      inputFields: [
        {
          key: 'conversation_id',
          label: 'Chat ID',
          type: 'string',
          required: false,
          helpText: `Optional: map **Chat ID** from a RoboFlow trigger to link the ${kind} to that chat.`,
        },
        columnFields(kind, true),
        RUN_ONCE_FIELD,
      ],
      perform: async (z, bundle) => {
        const body = await bodyFrom(z, bundle, kind);
        if (!body.data) body.data = {};
        const chat = String(bundle.inputData.conversation_id ?? '').trim();
        if (chat) body.conversation_id = chat;
        const headers = onceHeaders(bundle, `create_${kind}`, body);
        const response = await z.request({ url: apiUrl(path), method: 'POST', body, headers });
        return response.data;
      },
      sample: recordSample(kind),
      outputFields: [...recordOutput(kind), { key: 'warning', label: 'Warning' }],
    },
  };
};

const updateRecord = (kind) => {
  const { Noun, path } = KINDS[kind];
  return {
    key: `update_${kind}`,
    noun: Noun,
    display: {
      label: `Update ${Noun}`,
      description: `Changes the status or columns of a ${kind}, found by its number. Columns left empty keep their value.`,
    },
    operation: {
      inputFields: [
        {
          key: 'number',
          label: `${Noun} Number`,
          type: 'string',
          required: true,
          helpText: `The ${kind} number, for example from the New ${Noun} trigger.`,
        },
        columnFields(kind, false),
      ],
      perform: async (z, bundle) => {
        const body = await bodyFrom(z, bundle, kind);
        if (!body.data && !body.status) {
          throw new z.errors.Error('Fill in a status or at least one column to change.', 'NOTHING_TO_UPDATE', 400);
        }
        const number = String(bundle.inputData.number ?? '').trim();
        const response = await z.request({ url: apiUrl(`${path}/${encodeURIComponent(number)}`), method: 'PATCH', body });
        return response.data;
      },
      sample: recordSample(kind),
      outputFields: recordOutput(kind),
    },
  };
};

module.exports = {
  KINDS,
  recordSample,
  recordOutput,
  createOrder: createRecord('order'),
  updateOrder: updateRecord('order'),
  createTicket: createRecord('ticket'),
  updateTicket: updateRecord('ticket'),
};

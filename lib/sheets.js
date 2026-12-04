'use strict';

const { apiUrl } = require('./http');

/** Order and ticket cells RoboFlow fills itself (the actions API refuses them in `data`). */
const RECORD_RESERVED = new Set([
  'id', 'order_number', 'ticket_number', 'platform', 'status', 'handled_by', 'created_at', 'updated_at', 'deleted_at',
]);

/** Prefix for a column's input field, so column keys never clash with the action's own fields. */
const FIELD_PREFIX = 'field__';

/** The project's sheets and their columns (GET /v1/sheets). */
const loadSheets = async (z) => {
  const response = await z.request({ url: apiUrl('/sheets') });
  return Array.isArray(response.data?.sheets) ? response.data.sheets : [];
};

const loadSheet = async (z, slug) => (await loadSheets(z)).find((s) => s.slug === slug) || null;

const optionChoices = (col) =>
  Array.isArray(col.options) && col.options.length > 0 ? col.options.map((o) => String(o)) : undefined;

/** A Zapier input field for one sheet column. */
const inputFieldFor = (col, { key = col.key, required = false } = {}) => {
  const field = { key, label: String(col.name || col.key), required };
  switch (col.type) {
    case 'number':
    case 'currency':
      field.type = 'number';
      break;
    case 'checkbox':
      field.type = 'boolean';
      break;
    case 'long_text':
      field.type = 'text';
      break;
    case 'date':
      field.type = 'string';
      field.helpText = 'A date like 2026-12-31, or a date and time like 2026-12-31T18:30.';
      break;
    case 'select': {
      field.type = 'string';
      const choices = optionChoices(col);
      if (choices) field.choices = choices;
      break;
    }
    default:
      field.type = 'string';
  }
  return field;
};

const isBlank = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');

const TRUE_WORDS = new Set(['true', 'yes', '1', 'on']);
const FALSE_WORDS = new Set(['false', 'no', '0', 'off']);

/** A mapped value in the form RoboFlow stores for the column (Zapier sends most values as text). */
const toCell = (col, value) => {
  if (col?.type === 'checkbox' && typeof value !== 'boolean') {
    const word = String(value).trim().toLowerCase();
    if (TRUE_WORDS.has(word)) return true;
    if (FALSE_WORDS.has(word)) return false;
  }
  if (typeof value === 'string') return value.trim();
  return value;
};

/**
 * Column values from the action's input, by column key. Empty values are left out, so a step whose
 * mapped value happens to be empty never wipes what is already in RoboFlow.
 */
const cellsFrom = (inputData, columns) => {
  const byKey = new Map(columns.map((c) => [c.key, c]));
  const cells = {};
  for (const [name, value] of Object.entries(inputData || {})) {
    if (!name.startsWith(FIELD_PREFIX) || isBlank(value)) continue;
    const key = name.slice(FIELD_PREFIX.length);
    cells[key] = toCell(byKey.get(key), value);
  }
  return cells;
};

module.exports = { RECORD_RESERVED, FIELD_PREFIX, loadSheets, loadSheet, inputFieldFor, optionChoices, isBlank, toCell, cellsFrom };

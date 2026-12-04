'use strict';

const { apiUrl } = require('../lib/http');
const { loadSheet, inputFieldFor, isBlank, toCell } = require('../lib/sheets');

const MAX_UPSERT_ROWS = 500; // RoboFlow's limit for one call; the whole batch is written or none of it

const writable = (col) => !col.read_only;

/** Key column choice and one line-item group with the sheet's columns. */
const sheetFields = async (z, bundle) => {
  const slug = String(bundle.inputData.sheet || '').trim();
  if (!slug) return [];
  const sheet = await loadSheet(z, slug);
  if (!sheet) return [];
  const columns = sheet.columns.filter(writable);
  return [
    {
      key: 'key',
      label: 'Match Rows By',
      type: 'string',
      required: true,
      choices: Object.fromEntries(columns.filter((c) => c.type !== 'checkbox').map((c) => [c.key, String(c.name || c.key)])),
      helpText: 'The column that identifies a row, such as a product name or code. A row with the same value is updated; others are added.',
    },
    {
      key: 'rows',
      label: 'Rows',
      helpText: `Map line items to send many rows at once (up to ${MAX_UPSERT_ROWS}), or single values for one row. Empty values keep what is in the sheet.`,
      children: columns.map((c) => inputFieldFor(c)),
    },
  ];
};

/** The rows Zapier sends: line items come as an array of objects, single values as one object. */
const rowsFrom = (raw) => {
  if (Array.isArray(raw)) return raw.filter((r) => r && typeof r === 'object');
  if (raw && typeof raw === 'object') return [raw];
  return [];
};

const createOrUpdateSheetRows = {
  key: 'upsert_sheet_rows',
  noun: 'Sheet Row',
  display: {
    label: 'Create or Update Sheet Rows',
    description: 'Adds rows to a RoboFlow sheet, such as your catalog or price list, or updates the rows that match. All rows are saved, or none.',
  },
  operation: {
    inputFields: [
      { key: 'sheet', label: 'Sheet', type: 'string', required: true, dynamic: 'sheet_list.id.name', altersDynamicFields: true },
      sheetFields,
      {
        key: 'create_missing',
        label: 'Add Rows That Do Not Match',
        type: 'boolean',
        required: false,
        default: 'yes',
        helpText: 'Choose No to only update rows that already exist; the others are listed in the result.',
      },
    ],
    perform: async (z, bundle) => {
      const slug = String(bundle.inputData.sheet || '').trim();
      const keyColumn = String(bundle.inputData.key || '').trim();
      const sheet = await loadSheet(z, slug);
      if (!sheet) throw new z.errors.Error('This sheet is not in your RoboFlow project.', 'SHEET_NOT_FOUND', 404);
      const byKey = new Map(sheet.columns.map((c) => [c.key, c]));

      const rows = rowsFrom(bundle.inputData.rows)
        .map((raw) => {
          const row = {};
          for (const [key, value] of Object.entries(raw)) {
            if (byKey.has(key) && !isBlank(value)) row[key] = toCell(byKey.get(key), value);
          }
          return row;
        })
        .filter((row) => Object.keys(row).length > 0);

      if (rows.length === 0) throw new z.errors.Error('Map at least one row with values.', 'INVALID_ROWS', 400);
      if (rows.length > MAX_UPSERT_ROWS) {
        throw new z.errors.Error(`At most ${MAX_UPSERT_ROWS} rows per step; this step has ${rows.length}.`, 'TOO_MANY_ROWS', 400);
      }
      const no = String(bundle.inputData.create_missing ?? '').trim().toLowerCase();
      const response = await z.request({
        url: apiUrl(`/sheets/${encodeURIComponent(slug)}/rows:upsert`),
        method: 'POST',
        body: { key: keyColumn, rows, create_missing: !['false', 'no', '0'].includes(no) },
      });
      return response.data;
    },
    sample: { sheet: 'catalog', key: 'name', created: 1, updated: 2, unchanged: 0, missing_count: 0, missing: [] },
    outputFields: [
      { key: 'sheet', label: 'Sheet' },
      { key: 'key', label: 'Matched By' },
      { key: 'created', label: 'Rows Added', type: 'integer' },
      { key: 'updated', label: 'Rows Updated', type: 'integer' },
      { key: 'unchanged', label: 'Rows Unchanged', type: 'integer' },
      { key: 'missing_count', label: 'Rows Not Found', type: 'integer' },
      { key: 'missing', label: 'Not Found Values', list: true },
    ],
  },
};

module.exports = { createOrUpdateSheetRows, MAX_UPSERT_ROWS };

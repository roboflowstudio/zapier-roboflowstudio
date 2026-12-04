'use strict';

const { loadSheets } = require('../lib/sheets');

/** Hidden: fills the Sheet dropdown of Create or Update Sheet Rows with the sheets it can write. */
module.exports = {
  key: 'sheet_list',
  noun: 'Sheet',
  display: {
    label: 'List Sheets',
    description: 'Lists the sheets that Create or Update Sheet Rows can write.',
    hidden: true,
  },
  operation: {
    perform: async (z) =>
      (await loadSheets(z)).filter((s) => s.bulk_writable).map((s) => ({ id: s.slug, name: String(s.name || s.slug) })),
    sample: { id: 'catalog', name: 'Catalog' },
    outputFields: [
      { key: 'id', label: 'Sheet Key' },
      { key: 'name', label: 'Sheet Name' },
    ],
  },
};

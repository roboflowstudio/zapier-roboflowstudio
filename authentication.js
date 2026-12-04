'use strict';

const { apiUrl } = require('./lib/http');

/** Checks the key with GET /v1/me, which every valid key may call. */
const test = async (z) => {
  const response = await z.request({ url: apiUrl('/me') });
  return response.data;
};

module.exports = {
  type: 'custom',
  fields: [
    {
      key: 'apiKey',
      label: 'API Key',
      type: 'password',
      required: true,
      helpText:
        'Create a key in [RoboFlow Studio](https://roboflows.studio/dashboard?tab=integrations) → Integrations → API keys, and tick what your Zaps may do. It starts with `rf_live_` and is shown only once.',
    },
  ],
  test,
  // The project this key belongs to, so users can tell their connections apart
  connectionLabel: '{{project.name}}',
};

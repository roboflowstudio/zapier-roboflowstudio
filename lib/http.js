'use strict';

const { API_BASE_URL } = require('./constants');

/** Full address of a RoboFlow API v1 path, e.g. apiUrl('/me'). */
const apiUrl = (path) => `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;

const isRoboFlowApi = (url) => typeof url === 'string' && url.startsWith(`${API_BASE_URL}/`);

/** Sends the user's API key, and only to RoboFlow's own API. */
const addApiKey = (request, z, bundle) => {
  const apiKey = String(bundle.authData?.apiKey ?? '').trim();
  if (isRoboFlowApi(request.url)) {
    if (apiKey) request.headers = { ...request.headers, Authorization: `Bearer ${apiKey}` };
    // handleErrors turns a 429 into Zapier's throttle error itself, with RoboFlow's message and Retry-After
    request.throwForThrottlingEarly = false;
  }
  request.headers = { Accept: 'application/json', ...request.headers };
  return request;
};

/** RoboFlow's own reason for a refused call: { error, message }. */
const readProblem = (response) => {
  let body = response.data;
  if (!body || typeof body !== 'object') {
    try {
      body = JSON.parse(response.content);
    } catch {
      body = null;
    }
  }
  const code = body && typeof body.error === 'string' ? body.error : `HTTP_${response.status}`;
  const message =
    body && typeof body.message === 'string' && body.message.trim()
      ? body.message.trim()
      : `RoboFlow Studio answered with HTTP ${response.status}. Please try again in a moment.`;
  // Row-level problems from a sheet upsert, e.g. "Row 2: Price must be a number"
  const details = Array.isArray(body?.errors)
    ? body.errors.slice(0, 5).map((e) => `Row ${e?.row ?? '?'}: ${e?.message ?? 'invalid'}`).join('; ')
    : '';
  return { code, message: details ? `${message} ${details}` : message };
};

/** Throws RoboFlow's refusal as a Zapier error that shows RoboFlow's own message. */
const throwProblem = (response, z) => {
  const { code, message } = readProblem(response);

  if (response.status === 401 && code === 'INVALID_API_KEY') {
    // The key was revoked or never existed: Zapier asks the user to reconnect
    throw new z.errors.ExpiredAuthError(message);
  }
  if (response.status === 429) {
    const retryAfter = Number.parseInt(response.getHeader('retry-after'), 10);
    throw new z.errors.ThrottledError(message, Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 60);
  }
  throw new z.errors.Error(message, code, response.status);
};

/** afterResponse: turns RoboFlow's refusals into Zapier errors with RoboFlow's own message. */
const handleErrors = (response, z) => {
  if (response.status < 400 || !isRoboFlowApi(response.request?.url)) return response;
  if (response.request?.skipThrowForStatus) return response; // the caller reads this status itself
  return throwProblem(response, z);
};

module.exports = { apiUrl, addApiKey, handleErrors, throwProblem, readProblem, isRoboFlowApi };

'use strict';

const crypto = require('node:crypto');

/** RoboFlow refuses nothing older; receivers refuse a signature further than this from their clock. */
const SIGNATURE_TOLERANCE_SECONDS = 300;

/**
 * Checks `x-roboflow-signature: t=<unix seconds>,v1=<hex HMAC-SHA256(secret, "<t>.<raw body>")>`,
 * the same check as RoboFlow's reference code and the n8n trigger. The timestamp is inside the
 * signed text, so an old call cannot be replayed with a new time.
 */
const verifySignature = (secret, header, rawBody, nowSeconds = Math.floor(Date.now() / 1000)) => {
  if (!secret || typeof secret !== 'string' || !header || typeof header !== 'string') return false;
  if (typeof rawBody !== 'string' || rawBody.length === 0) return false;
  const parts = new Map();
  for (const piece of header.split(',')) {
    const i = piece.indexOf('=');
    if (i > 0) parts.set(piece.slice(0, i).trim(), piece.slice(i + 1).trim());
  }
  const t = Number(parts.get('t'));
  const v1 = parts.get('v1') || '';
  if (!Number.isInteger(t) || !/^[0-9a-f]{64}$/.test(v1)) return false;
  if (Math.abs(nowSeconds - t) > SIGNATURE_TOLERANCE_SECONDS) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${t}.${rawBody}`, 'utf8').digest();
  return crypto.timingSafeEqual(expected, Buffer.from(v1, 'hex'));
};

/** A header from Zapier's raw request, whatever its case or Zapier's "Http-" prefix. */
const readHeader = (headers, name) => {
  if (!headers || typeof headers !== 'object') return undefined;
  const wanted = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    const normal = key.toLowerCase().replace(/_/g, '-').replace(/^http-/, '');
    if (normal === wanted) return Array.isArray(value) ? value[0] : value;
  }
  return undefined;
};

module.exports = { verifySignature, readHeader, SIGNATURE_TOLERANCE_SECONDS };

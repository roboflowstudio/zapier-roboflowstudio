'use strict';

const { apiUrl, throwProblem } = require('./http');
const { verifySignature, readHeader } = require('./signature');
const { sampleEvent } = require('./samples');
const { outputFieldsFor } = require('./outputFields');
const { loadKeyName, madeByConnection, GUARDED_TYPES } = require('./loopGuard');

/**
 * One instant trigger for one RoboFlow event (Zapier "REST hook"):
 *
 * - Turning a Zap on adds a RoboFlow webhook for Zapier's address (POST /v1/webhooks, source zapier).
 *   RoboFlow's answer, with the signing secret, is kept by Zapier as the subscription.
 * - Turning it off removes that webhook (DELETE /v1/webhooks/:id); one already removed is fine.
 * - Each delivery is checked against the signing secret over the raw body; a call that is not
 *   signed by RoboFlow, is older than five minutes or is another event type is dropped.
 * - The sample is RoboFlow's latest real event of the type (last 7 days), else a made-up one.
 * - Something this Zap's own connection made never starts it (lib/loopGuard.js), so it cannot loop.
 */
const makeHookTrigger = ({ key, event, noun, label, description }) => {
  const performSubscribe = async (z, bundle) => {
    const response = await z.request({
      url: apiUrl('/webhooks'),
      method: 'POST',
      body: { url: bundle.targetUrl, events: [event], name: `Zapier: ${label}`, source: 'zapier' },
    });
    const { id, signing_secret: signingSecret } = response.data || {};
    if (!id || !signingSecret) throw new z.errors.Error('RoboFlow Studio did not confirm the webhook. Please try again.', 'NO_WEBHOOK', 502);
    const subscription = { id, signing_secret: signingSecret };
    if (GUARDED_TYPES.has(event)) subscription.key_name = await loadKeyName(z);
    return subscription;
  };

  const performUnsubscribe = async (z, bundle) => {
    const id = bundle.subscribeData?.id;
    if (!id) return {};
    const response = await z.request({ url: apiUrl(`/webhooks/${encodeURIComponent(id)}`), method: 'DELETE', skipThrowForStatus: true });
    if (response.status === 204 || response.status === 404) return {}; // 404: already removed in RoboFlow
    return throwProblem(response, z);
  };

  const perform = async (z, bundle) => {
    const raw = bundle.rawRequest || {};
    const body = typeof raw.content === 'string' ? raw.content : '';
    const signature = readHeader(raw.headers, 'x-roboflow-signature');
    if (!verifySignature(bundle.subscribeData?.signing_secret, signature, body)) {
      z.console.log('Ignored a call that is not signed by RoboFlow Studio, or is too old.');
      return [];
    }
    let envelope;
    try {
      envelope = JSON.parse(body);
    } catch {
      return [];
    }
    // Send test event (test.ping) and anything else this Zap did not ask for are not passed on
    if (!envelope || envelope.type !== event || typeof envelope.id !== 'string') return [];
    if (GUARDED_TYPES.has(event)) {
      // Zaps turned on before the guard existed have no saved key name: look it up
      const keyName = bundle.subscribeData?.key_name || (await loadKeyName(z));
      if (madeByConnection(envelope, keyName)) {
        z.console.log(`Skipped ${envelope.type} ${envelope.id}: made by this Zap's own connection (loop guard).`);
        return [];
      }
    }
    return [envelope];
  };

  const performList = async (z) => {
    const response = await z.request({ url: apiUrl('/webhooks/sample'), params: { event } });
    return response.data && typeof response.data === 'object' ? [response.data] : [];
  };

  return {
    key,
    noun,
    display: { label, description },
    operation: {
      type: 'hook',
      performSubscribe,
      performUnsubscribe,
      perform,
      performList,
      sample: sampleEvent(event),
      outputFields: outputFieldsFor(event),
    },
  };
};

module.exports = { makeHookTrigger };

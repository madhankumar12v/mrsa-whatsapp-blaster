import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCampaignAudience } from '../src/lib/campaignAudience.js';

const optedIn = (id, phone, extra = {}) => ({
  id, name: id, phone, consent: 'Opted in', consentAt: '2026-12-01T00:00:00.000Z',
  source: 'Website form', consentEvidence: 'Form record 123', consentScope: 'marketing', ...extra,
});

test('includes only complete marketing opt-ins and normalizes Indian numbers', () => {
  const result = buildCampaignAudience([optedIn('a', '9876543210')]);
  assert.equal(result.eligibleCount, 1);
  assert.equal(result.eligible[0].waPhone, '919876543210');
});

test('fails closed for opted-out, pending, missing evidence, utility-only and invalid numbers', () => {
  const result = buildCampaignAudience([
    { id: 'out', phone: '9876543210', consent: 'Opted out' },
    { id: 'pending', phone: '9876543211', consent: 'Pending' },
    optedIn('evidence', '9876543212', { consentEvidence: '' }),
    optedIn('utility', '9876543213', { consentScope: 'utility' }),
    optedIn('invalid', '123'),
  ]);
  assert.equal(result.eligibleCount, 0);
  assert.equal(result.exclusions.optedOut, 1);
  assert.equal(result.exclusions.pendingOrUnknown, 1);
  assert.equal(result.exclusions.missingConsentEvidence, 1);
  assert.equal(result.exclusions.wrongConsentScope, 1);
  assert.equal(result.exclusions.invalidPhone, 1);
});

test('an opted-out duplicate phone suppresses every record with that number', () => {
  const result = buildCampaignAudience([
    optedIn('optin', '9876543210'),
    { id: 'optout', phone: '+91 98765 43210', consent: 'Opted out' },
  ]);
  assert.equal(result.eligibleCount, 0);
  assert.equal(result.exclusions.optedOut, 2);
});

test('deduplicates eligible phone numbers', () => {
  const result = buildCampaignAudience([
    optedIn('first', '9876543210'),
    optedIn('second', '+91 98765 43210'),
  ]);
  assert.equal(result.eligibleCount, 1);
  assert.equal(result.exclusions.duplicate, 1);
});

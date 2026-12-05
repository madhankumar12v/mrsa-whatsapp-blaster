export function phoneForWhatsApp(value) {
  let phone = String(value || '').replace(/\D/g, '');
  if (phone.length === 10) phone = '91' + phone;
  if (phone.startsWith('0') && phone.length === 11) phone = '91' + phone.slice(1);
  if (phone.startsWith('0091')) phone = phone.slice(2);
  return phone.length >= 8 && phone.length <= 15 && !phone.startsWith('0') ? phone : null;
}

function hasValue(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

export function buildCampaignAudience(contacts = []) {
  const source = Array.isArray(contacts) ? contacts : [];
  const optedOutPhones = new Set(
    source.filter(contact => contact?.consent === 'Opted out')
      .map(contact => phoneForWhatsApp(contact?.phone))
      .filter(Boolean)
  );
  const seen = new Set();
  const eligible = [];
  const exclusions = {
    optedOut: 0,
    pendingOrUnknown: 0,
    missingConsentEvidence: 0,
    wrongConsentScope: 0,
    invalidPhone: 0,
    duplicate: 0,
  };
  const excluded = [];

  for (const contact of source) {
    let reason = '';
    const phone = phoneForWhatsApp(contact?.phone);

    if (contact?.consent === 'Opted out' || (phone && optedOutPhones.has(phone))) {
      reason = 'optedOut';
    } else if (contact?.consent !== 'Opted in') {
      reason = 'pendingOrUnknown';
    } else if (!contact?.consentAt || Number.isNaN(Date.parse(contact.consentAt)) ||
      !hasValue(contact?.source) || !hasValue(contact?.consentEvidence)) {
      reason = 'missingConsentEvidence';
    } else if (!['marketing', 'all'].includes(contact?.consentScope)) {
      reason = 'wrongConsentScope';
    } else if (!phone) {
      reason = 'invalidPhone';
    } else if (seen.has(phone)) {
      reason = 'duplicate';
    }

    if (reason) {
      exclusions[reason] += 1;
      excluded.push({ id: contact?.id, name: contact?.name || 'Unnamed contact', phone: contact?.phone || '', reason });
      continue;
    }

    seen.add(phone);
    eligible.push({ ...contact, waPhone: phone });
  }

  return {
    eligible,
    excluded,
    exclusions,
    total: source.length,
    eligibleCount: eligible.length,
    excludedCount: excluded.length,
  };
}

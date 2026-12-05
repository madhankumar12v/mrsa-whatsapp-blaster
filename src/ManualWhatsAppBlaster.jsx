import React, { useMemo, useState } from 'react';
import { MessageCircle, ChevronRight, CheckCircle2, ShieldCheck, Users, ClipboardCheck, AlertTriangle } from 'lucide-react';
import { buildCampaignAudience } from './lib/campaignAudience.js';

const exclusionLabels = [
  ['optedOut', 'Opted out / suppressed'],
  ['pendingOrUnknown', 'Pending or unknown consent'],
  ['missingConsentEvidence', 'Missing consent date, source or evidence'],
  ['wrongConsentScope', 'Not approved for marketing'],
  ['invalidPhone', 'Invalid phone number'],
  ['duplicate', 'Duplicate phone number'],
];

export default function ManualWhatsAppBlaster({ contacts = [], notify = () => {} }) {
  const [campaignName, setCampaignName] = useState('');
  const [message, setMessage] = useState('');
  const [index, setIndex] = useState(0);
  const [completed, setCompleted] = useState([]);
  const [query, setQuery] = useState('');
  const [approvedSignature, setApprovedSignature] = useState('');

  const audienceReport = useMemo(() => buildCampaignAudience(contacts), [contacts]);
  const signature = useMemo(() => JSON.stringify({
    campaignName: campaignName.trim(),
    message: message.trim(),
    contactFingerprint: contacts.map(contact => ({ id: contact.id, phone: contact.phone, consent: contact.consent, consentAt: contact.consentAt, source: contact.source, consentEvidence: contact.consentEvidence, consentScope: contact.consentScope })),
    exclusions: audienceReport.exclusions,
  }), [campaignName, message, audienceReport]);
  const isApproved = Boolean(approvedSignature && approvedSignature === signature);
  const audience = audienceReport.eligible;
  const pending = isApproved ? audience.filter(contact => !completed.includes(contact.id)) : [];
  const current = pending[Math.min(index, Math.max(0, pending.length - 1))] || null;
  const personalized = message.replaceAll('{{name}}', current?.name || '').replaceAll('{name}', current?.name || '');

  function approveReview() {
    if (!campaignName.trim() || !message.trim()) {
      notify('Enter a campaign name and message before reviewing.');
      return;
    }
    if (!audience.length) {
      notify('No eligible contacts. Review the exclusion reasons before continuing.');
      return;
    }
    setApprovedSignature(signature);
    setIndex(0);
    notify('Audience review confirmed for this browser session. No message has been sent.');
  }

  function openCurrent() {
    if (!isApproved || !current) return;
    const url = 'https://wa.me/' + current.waPhone + '?text=' + encodeURIComponent(personalized);
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  function markSent() {
    if (!isApproved || !current) return;
    setCompleted(old => old.includes(current.id) ? old : [...old, current.id]);
    setIndex(0);
    notify('Recorded your manual confirmation. WhatsApp delivery is not verified by this website.');
  }

  function resetQueue() {
    setCompleted([]);
    setIndex(0);
  }

  const filtered = pending.filter(contact =>
    (contact.name + ' ' + contact.phone).toLowerCase().includes(query.toLowerCase())
  );

  return <section className="panel" style={{ padding: 20, marginBottom: 18, border: '1px solid #cfe7dc' }}>
    <div className="panel-head" style={{ padding: '0 0 14px' }}>
      <div><h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}><MessageCircle size={18}/> Local WhatsApp Campaign Review</h2>
        <p>Build a consent-checked audience, review exclusions and confirm the campaign before opening any recipient chat.</p></div>
      <span className="status active">₹0 default budget</span>
    </div>

    <div className="compliance" style={{ margin: '0 0 16px' }}><ShieldCheck size={17}/><div>
      <b>Fail-closed consent filter</b>
      <span>Only marketing or all-scope opt-ins with a valid consent date, source, evidence and phone number are eligible. An opted-out duplicate number suppresses that number across the audience.</span>
    </div></div>

    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 12 }}>
      <label className="module-label">Campaign name<input value={campaignName} onChange={event => { setApprovedSignature(""); setCampaignName(event.target.value); }} placeholder="e.g. MrSa customer update"/></label>
    </div>
    <label className="module-label" style={{ display: 'block', marginTop: 12 }}>Message<textarea rows="4" value={message} onChange={event => { setApprovedSignature(""); setMessage(event.target.value); }} placeholder="Hi {{name}}, your message here…"/></label>
    <small style={{ display: 'block', color: '#718096', marginTop: 5 }}>Personalisation: use <b>{'{{name}}'}</b> or <b>{'{name}'}</b>. Changing the campaign, message or audience invalidates the review confirmation.</small>

    <div className="stats" style={{ padding: '16px 0', gridTemplateColumns: 'repeat(auto-fit,minmax(140px,1fr))' }}>
      <div className="stat"><div className="stat-label">Total contacts<Users size={16}/></div><strong>{audienceReport.total.toLocaleString('en-IN')}</strong><small>Workspace contacts loaded</small></div>
      <div className="stat"><div className="stat-label">Eligible<CheckCircle2 size={16}/></div><strong>{audienceReport.eligibleCount.toLocaleString('en-IN')}</strong><small>Marketing consent verified</small></div>
      <div className="stat"><div className="stat-label">Excluded<AlertTriangle size={16}/></div><strong>{audienceReport.excludedCount.toLocaleString('en-IN')}</strong><small>Fail-closed exclusions</small></div>
    </div>

    <section style={{ border: '1px solid #e4eaf1', borderRadius: 12, padding: 14, marginBottom: 14 }}>
      <h3 style={{ margin: '0 0 10px', fontSize: 14 }}>Why contacts are excluded</h3>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 8 }}>
        {exclusionLabels.map(([key, label]) => <div key={key} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '8px 10px', background: '#f7f9fc', borderRadius: 8, fontSize: 12 }}>
          <span>{label}</span><b>{audienceReport.exclusions[key]}</b>
        </div>)}
      </div>
    </section>

    {audienceReport.excluded.length > 0 && <details style={{ marginBottom: 14 }}>
      <summary style={{ cursor: 'pointer', fontSize: 12, color: '#536176' }}>View excluded contact details ({audienceReport.excluded.length})</summary>
      <div style={{ maxHeight: 180, overflowY: 'auto', marginTop: 8 }}>
        {audienceReport.excluded.slice(0, 100).map((contact, position) => <div key={contact.id || position} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: 7, borderBottom: '1px solid #edf0f4', fontSize: 12 }}>
          <span>{contact.name} · {contact.phone}</span><b>{exclusionLabels.find(([key]) => key === contact.reason)?.[1] || contact.reason}</b>
        </div>)}
      </div>
      {audienceReport.excluded.length > 100 && <small>Showing the first 100 exclusions.</small>}
    </details>}

    <section style={{ border: '1px solid #e4eaf1', borderRadius: 12, padding: 14, display: 'grid', gap: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
        <b><ClipboardCheck size={16} style={{ verticalAlign: 'middle', marginRight: 6 }}/>Campaign review</b>
        <span className={'status ' + (isApproved ? 'active' : 'pending')}>{isApproved ? 'Review confirmed' : 'Review required'}</span>
      </div>
      <div style={{ fontSize: 13 }}><b>{campaignName || 'Campaign name not entered'}</b><p style={{ whiteSpace: 'pre-wrap', margin: '6px 0', color: '#536176' }}>{message || 'Message preview will appear here.'}</p></div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', fontSize: 12, color: '#68778c' }}>
        <span>Recipients: {audienceReport.eligibleCount}</span><span>Excluded: {audienceReport.excludedCount}</span><span>Budget: ₹0</span>
      </div>
      <button className="button primary" type="button" onClick={approveReview} disabled={!campaignName.trim() || !message.trim() || !audience.length}>
        <ClipboardCheck size={15}/> {isApproved ? 'Refresh review confirmation' : 'Confirm campaign review'}
      </button>
      <small style={{ color: '#718096' }}>This is a temporary browser-session review confirmation for Phase 1, not a server-recorded approval. Persistent approval and audit history are a later phase.</small>
    </section>

    {isApproved && current ? <div style={{ border: '1px solid #e4eaf1', borderRadius: 12, padding: 16, display: 'grid', gap: 10, marginTop: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}><b>Next recipient: {current.name || 'Customer'}</b><span style={{ fontSize: 12, color: '#68778c' }}>{current.phone}</span></div>
      <div style={{ background: '#f6f8fb', padding: 12, borderRadius: 8, whiteSpace: 'pre-wrap', fontSize: 13 }}>{personalized}</div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className="button primary" type="button" onClick={openCurrent}><MessageCircle size={15}/> Open WhatsApp chat</button>
        <button className="button light" type="button" onClick={markSent}><CheckCircle2 size={15}/> I sent it — next</button>
        <button className="button light" type="button" onClick={() => setIndex(value => Math.min(value + 1, Math.max(0, pending.length - 1)))} disabled={pending.length < 2}><ChevronRight size={15}/> Skip for now</button>
      </div>
      <small style={{ color: '#718096' }}>WhatsApp opens with a draft only. You must verify the recipient and manually press Send. This app does not click Send or verify delivery.</small>
    </div> : isApproved ? <div className="empty" style={{ marginTop: 14 }}><CheckCircle2 size={25}/><b>Queue complete</b><span>All eligible contacts have been marked complete.</span><button className="button light" type="button" onClick={resetQueue}>Reset queue</button></div> : <div className="empty" style={{ marginTop: 14 }}><ShieldCheck size={24}/><b>Recipient queue is locked</b><span>Confirm the campaign review to unlock one-recipient-at-a-time assistance.</span></div>}

    {isApproved && pending.length > 1 && <label className="module-label" style={{ display: 'block', marginTop: 12 }}>Find next recipient<input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search name or phone"/></label>}
    {isApproved && query && <div style={{ maxHeight: 180, overflowY: 'auto', marginTop: 8 }}>{filtered.slice(0, 30).map(contact => <button key={contact.id} type="button" className="more" style={{ display: 'block', width: '100%', textAlign: 'left', padding: 8 }} onClick={() => { setIndex(pending.findIndex(item => item.id === contact.id)); setQuery(''); }}>{contact.name} · {contact.phone}</button>)}</div>}

    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
      <small style={{ color: '#718096' }}>Local assistance only · No Meta API call · No automatic WhatsApp delivery · ₹0 default budget.</small>
      <button className="button light" type="button" onClick={resetQueue} disabled={!completed.length}>Reset progress</button>
    </div>
  </section>;
}

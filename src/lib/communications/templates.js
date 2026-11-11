/**
 * Confirmation / assignment / follow-up email content (README Phase 9).
 * HTML is sanitized lightly; Zapier delivery happens via outbox.
 */

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildConfirmationEmail({ ticketNumber, title, requesterName }) {
  const subject = `Request received — ${ticketNumber}`;
  const summary = title || 'Your automation request';
  const text = [
    `Hi ${requesterName || 'there'},`,
    '',
    `We received your request ${ticketNumber}.`,
    summary,
    '',
    'You will get further updates by email when the status changes.',
  ].join('\n');

  const html = `
    <p>Hi ${escapeHtml(requesterName || 'there')},</p>
    <p>We received your request <strong>${escapeHtml(ticketNumber)}</strong>.</p>
    <p>${escapeHtml(summary)}</p>
    <p>You will get further updates by email when the status changes.</p>
  `.trim();

  return { subject, text, html };
}

export function buildAssignmentEmail({ ticketNumber, title, assigneeName }) {
  const subject = `Assigned — ${ticketNumber}`;
  const text = [
    `Hi ${assigneeName || 'team'},`,
    '',
    `You have been assigned ${ticketNumber}.`,
    title || '',
  ].join('\n');
  const html = `
    <p>Hi ${escapeHtml(assigneeName || 'team')},</p>
    <p>You have been assigned <strong>${escapeHtml(ticketNumber)}</strong>.</p>
    <p>${escapeHtml(title || '')}</p>
  `.trim();
  return { subject, text, html };
}

export function buildRequesterStatusEmail({ ticketNumber, statusLabel, publicNote }) {
  const subject = `Update — ${ticketNumber} is ${statusLabel}`;
  // Never include internal comments / routing details in requester notifications.
  const note = publicNote ? String(publicNote).slice(0, 500) : '';
  const text = [
    `Your request ${ticketNumber} is now ${statusLabel}.`,
    note,
  ]
    .filter(Boolean)
    .join('\n\n');
  const html = `
    <p>Your request <strong>${escapeHtml(ticketNumber)}</strong> is now <strong>${escapeHtml(statusLabel)}</strong>.</p>
    ${note ? `<p>${escapeHtml(note)}</p>` : ''}
  `.trim();
  return { subject, text, html };
}

export function buildFollowUpDraft({
  ticketNumber,
  to,
  cc = [],
  subject,
  message,
  includeSummary = false,
  summary = '',
}) {
  const finalSubject = subject || `Follow-up — ${ticketNumber}`;
  const body = [message || '', includeSummary ? `\n\nSummary:\n${summary}` : '']
    .join('')
    .trim();
  return {
    to: to || '',
    cc: Array.isArray(cc) ? cc : [],
    subject: finalSubject,
    text: body,
    html: `<p>${escapeHtml(body).replace(/\n/g, '<br/>')}</p>`,
  };
}

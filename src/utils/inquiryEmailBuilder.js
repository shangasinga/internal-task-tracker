/**
 * Builds formatted inquiry emails for Zapier (HTML + plain text).
 * Map `inquiryMessageHtml` to your Zap's HTML body field in Gmail/Outlook.
 */

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function inlineFormat(text) {
  return escapeHtml(text).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
}

/** Turn user message into HTML paragraphs and lists. Supports **bold**, bullets, numbered lists, --- dividers. */
export function formatMessageBodyToHtml(message) {
  const blocks = String(message || '').split(/\n---\n/);
  const blockHtml = blocks.map((block) => {
    const lines = block.split('\n');
    const parts = [];
    let listType = null;
    let listItems = [];

    const flushList = () => {
      if (!listItems.length) return;
      const tag = listType === 'ol' ? 'ol' : 'ul';
      parts.push(
        `<${tag} style="margin:0 0 16px;padding-left:24px;color:#334155;">${listItems
          .map((item) => `<li style="margin-bottom:6px;">${inlineFormat(item)}</li>`)
          .join('')}</${tag}>`
      );
      listItems = [];
      listType = null;
    };

    for (const raw of lines) {
      const trimmed = raw.trim();

      if (!trimmed) {
        flushList();
        continue;
      }

      const bullet = trimmed.match(/^[-*•]\s+(.+)$/);
      const numbered = trimmed.match(/^\d+[.)]\s+(.+)$/);

      if (bullet) {
        if (listType && listType !== 'ul') flushList();
        listType = 'ul';
        listItems.push(bullet[1]);
        continue;
      }

      if (numbered) {
        if (listType && listType !== 'ol') flushList();
        listType = 'ol';
        listItems.push(numbered[1]);
        continue;
      }

      flushList();
      parts.push(
        `<p style="margin:0 0 14px;line-height:1.65;color:#334155;">${inlineFormat(trimmed)}</p>`
      );
    }

    flushList();
    return parts.join('\n');
  });

  const joined = blockHtml.filter(Boolean).join(
    '<hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0;"/>'
  );
  return joined || '<p style="margin:0;color:#64748b;">—</p>';
}

export function formatMessageBodyToPlain(message) {
  return String(message || '').trim();
}

const INQUIRY_TEMPLATES = {
  clarification: {
    label: 'Request clarification',
    greeting: (requestor) =>
      `Dear ${requestorName(requestor)},\n\nThank you for submitting your request. We are reviewing it and need a few additional details before we can proceed:`,
    bullets: [
      'Please clarify the expected outcome or success criteria.',
      'Confirm which systems or teams are affected.',
      'Share any deadlines or constraints we should be aware of.',
    ],
    closing:
      'Please reply to this email with the information above at your earliest convenience.\n\nKind regards,',
  },
  resubmission: {
    label: 'Request resubmission',
    greeting: (requestor) =>
      `Dear ${requestorName(requestor)},\n\nThank you for your submission. To process your request correctly, we need you to resubmit with the following updates:`,
    bullets: [
      'Include a clear title and description of the improvement.',
      'List all systems, departments, and markets involved.',
      'Provide realistic timing or urgency if applicable.',
    ],
    closing:
      'Once updated, please submit a new request through the usual channel.\n\nThank you for your cooperation,\n',
  },
  followup: {
    label: 'Follow-up',
    greeting: (requestor) =>
      `Dear ${requestorName(requestor)},\n\nWe are following up on your request and would appreciate your input:`,
    bullets: [],
    closing: 'We look forward to your response.\n\nBest regards,',
  },
};

function requestorEmail(row) {
  return row?.requestor || row?.requestedBy || row?.requesterEmail || '';
}

function asDisplayDate(value) {
  if (!value) return '';
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value?.toDate === 'function') {
    try {
      return value.toDate().toISOString().slice(0, 10);
    } catch {
      return '';
    }
  }
  return String(value);
}

function asSystems(row) {
  if (row?.systems_involved) return String(row.systems_involved);
  if (Array.isArray(row?.systemsInvolved)) return row.systemsInvolved.filter(Boolean).join(', ');
  if (Array.isArray(row?.systems)) return row.systems.filter(Boolean).join(', ');
  return '';
}

function requestorName(requestor) {
  if (!requestor) return 'Requestor';
  const local = String(requestor).split('@')[0];
  return local.replace(/[._]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function getInquiryTemplates() {
  return Object.entries(INQUIRY_TEMPLATES).map(([id, t]) => ({ id, label: t.label }));
}

export function applyInquiryTemplate(templateId, requestor) {
  const t = INQUIRY_TEMPLATES[templateId];
  if (!t) return { greeting: '', body: '', closing: '', subjectSuggestion: '' };

  const greeting = t.greeting(requestor);
  const intro = greeting.includes('\n\n')
    ? greeting.split('\n\n').slice(1).join('\n\n')
    : '';
  const bodyParts = [intro].filter(Boolean);
  if (t.bullets.length) {
    bodyParts.push(t.bullets.map((b) => `- ${b}`).join('\n'));
  }
  const subjectSuggestion =
    templateId === 'resubmission'
      ? 'Action required: please resubmit your request'
      : templateId === 'followup'
        ? 'Follow-up on your request'
        : 'Additional information needed for your request';

  return {
    greeting: greeting.split('\n\n')[0],
    body: bodyParts.join('\n\n'),
    closing: t.closing,
    subjectSuggestion,
  };
}

export function buildInquiryEmailHtml({
  subject,
  message,
  greeting,
  closing,
  sentBy,
  requestor,
  rowId,
  systems,
  description,
  submittedDate,
  actionRequired,
}) {
  const greetingHtml = greeting
    ? `<p style="margin:0 0 16px;line-height:1.65;color:#1e293b;font-size:15px;">${escapeHtml(greeting).replace(/\n/g, '<br/>')}</p>`
    : '';

  const bodyHtml = formatMessageBodyToHtml(message);
  const closingHtml = closing
    ? `<p style="margin:16px 0 0;line-height:1.65;color:#334155;white-space:pre-wrap;">${escapeHtml(closing).replace(/\n/g, '<br/>')}</p>`
    : '';

  const signature = sentBy
    ? `<p style="margin:8px 0 0;font-weight:600;color:#0f172a;">${escapeHtml(sentBy)}</p>
       <p style="margin:4px 0 0;font-size:12px;color:#64748b;">Sun King Operations Team</p>`
    : '';

  const actionBanner = actionRequired
    ? `<div style="margin:20px 0;padding:14px 16px;background:#fffbeb;border:1px solid #fcd34d;border-radius:10px;">
         <p style="margin:0;font-size:13px;font-weight:700;color:#92400e;">Action required</p>
         <p style="margin:6px 0 0;font-size:13px;color:#78350f;">Please respond to this email so we can continue processing your request.</p>
       </div>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:'Segoe UI',system-ui,-apple-system,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f1f5f9;padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 4px 24px rgba(15,23,42,0.08);">
        <tr>
          <td style="background:linear-gradient(135deg,#0f172a 0%,#1e293b 55%,#b45309 100%);padding:28px 32px;">
            <p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#fcd34d;">Sun King · Task inquiry</p>
            <h1 style="margin:0;font-size:20px;font-weight:700;color:#ffffff;line-height:1.3;">${escapeHtml(subject)}</h1>
            ${rowId ? `<p style="margin:8px 0 0;font-size:12px;color:#cbd5e1;">Reference: ${escapeHtml(rowId)}</p>` : ''}
          </td>
        </tr>
        <tr>
          <td style="padding:28px 32px;">
            ${greetingHtml}
            ${actionBanner}
            <div style="font-size:15px;">${bodyHtml}</div>
            ${closingHtml}
            ${signature}
          </td>
        </tr>
        <tr>
          <td style="padding:0 32px 28px;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;">
              <tr><td style="padding:16px 18px;">
                <p style="margin:0 0 12px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#64748b;">Original request</p>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="font-size:13px;">
                  <tr><td style="padding:4px 0;color:#64748b;width:100px;">Requestor</td><td style="padding:4px 0;color:#1e293b;font-weight:500;">${escapeHtml(requestor || '—')}</td></tr>
                  <tr><td style="padding:4px 0;color:#64748b;">Submitted</td><td style="padding:4px 0;color:#1e293b;">${escapeHtml(submittedDate || '—')}</td></tr>
                  <tr><td style="padding:4px 0;color:#64748b;">Systems</td><td style="padding:4px 0;color:#1e293b;">${escapeHtml(systems || '—')}</td></tr>
                </table>
                ${description ? `<p style="margin:12px 0 0;padding:12px;background:#ffffff;border-radius:8px;border:1px solid #e2e8f0;font-size:13px;line-height:1.55;color:#475569;white-space:pre-wrap;">${escapeHtml(description)}</p>` : ''}
              </td></tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding:16px 32px;background:#f8fafc;border-top:1px solid #e2e8f0;">
            <p style="margin:0;font-size:11px;color:#94a3b8;text-align:center;">This message was sent from the Sun King Project Management platform.</p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

export function buildInquiryEmailPlain({
  subject,
  message,
  greeting,
  closing,
  sentBy,
  requestor,
  rowId,
  systems,
  description,
  submittedDate,
  actionRequired,
}) {
  const divider = '─'.repeat(40);
  return [
    subject,
    rowId ? `Reference: ${rowId}` : '',
    '',
    actionRequired ? 'ACTION REQUIRED' : '',
    actionRequired
      ? 'Please respond to this email so we can continue processing your request.'
      : '',
    actionRequired ? '' : '',
    greeting || '',
    '',
    formatMessageBodyToPlain(message),
    '',
    closing || '',
    sentBy ? `\n${sentBy}\nSun King Operations Team` : '',
    '',
    divider,
    'ORIGINAL REQUEST',
    `Requestor: ${requestor || '—'}`,
    `Submitted: ${submittedDate || '—'}`,
    `Systems: ${systems || '—'}`,
    description ? `\n${description}` : '',
  ]
    .filter((line, i, arr) => line !== '' || (i > 0 && arr[i - 1] !== ''))
    .join('\n');
}

/** Full Zapier payload with HTML + plain variants. */
export function buildInquiryZapierPayload(formData, row, currentUser) {
  const sentBy = currentUser?.email || formData.sentBy || '';
  const requestor = requestorEmail(row);
  const description = row.improvement_description || row.description || row.title || '';
  const systems = asSystems(row);
  const submittedDate = asDisplayDate(
    row.timestamp || row.created_at || row.createdAt || row.submittedAt
  );
  const rowId = row.row_id || row.ticketNumber || row.id || '';
  const cc = String(formData.inquiryReceivers || '').trim();

  const emailFields = {
    subject: formData.inquirySubject,
    message: formData.inquiryMessage,
    greeting: formData.inquiryGreeting || '',
    closing: formData.inquiryClosing || '',
    sentBy,
    requestor,
    rowId,
    systems,
    description,
    submittedDate,
    actionRequired: formData.actionRequired !== false,
  };

  const html = buildInquiryEmailHtml(emailFields);
  const plain = buildInquiryEmailPlain(emailFields);

  return {
    inquirySubject: formData.inquirySubject || '',
    inquiryGreeting: formData.inquiryGreeting || '',
    inquiryMessage: formData.inquiryMessage || '',
    inquiryClosing: formData.inquiryClosing || '',
    inquiryReceivers: cc,
    cc,
    actionRequired: formData.actionRequired !== false ? 'true' : 'false',
    inquirySentDate: formData.inquirySentDate || new Date().toISOString(),
    sentBy,
    row_id: rowId,
    task_id: row.id || '',
    departments: row.departments || row.department || '',
    improvement_description: description,
    description,
    systems_involved: systems,
    requestor,
    to: requestor,
    timestamp: typeof submittedDate === 'string'
      ? submittedDate
      : submittedDate?.toISOString?.() || '',
    inquiryMessagePlain: plain,
    inquiryMessageHtml: html,
    inquiryEmailSubject: formData.inquirySubject || '',
    inquiryEmailBodyHtml: html,
    inquiryEmailBodyPlain: plain,
    // Common Zapier / Email-by-Zapier aliases
    subject: formData.inquirySubject || '',
    body_html: html,
    body_plain: plain,
    html_body: html,
    plain_body: plain,
    event: 'inquiry_sent',
  };
}

import { describe, expect, it } from 'vitest';
import {
  buildConfirmationEmail,
  buildRequesterStatusEmail,
  buildFollowUpDraft,
} from './templates';

describe('email templates', () => {
  it('confirmation includes ticket and summary', () => {
    const e = buildConfirmationEmail({
      ticketNumber: 'REQ-2026-000001',
      title: 'Automate payroll',
      requesterName: 'Ada',
    });
    expect(e.subject).toContain('REQ-2026-000001');
    expect(e.text).toContain('Automate payroll');
    expect(e.html).toContain('REQ-2026-000001');
  });

  it('requester status omits internal jargon safely', () => {
    const e = buildRequesterStatusEmail({
      ticketNumber: 'REQ-2026-000002',
      statusLabel: 'On Hold',
      publicNote: 'Waiting on vendor <script>',
    });
    expect(e.html).not.toContain('<script>');
    expect(e.html).toContain('&lt;script&gt;');
  });

  it('follow-up draft defaults To and subject', () => {
    const d = buildFollowUpDraft({
      ticketNumber: 'REQ-2026-000003',
      to: 'a@b.com',
      message: 'Need more detail',
    });
    expect(d.to).toBe('a@b.com');
    expect(d.subject).toContain('REQ-2026-000003');
  });
});

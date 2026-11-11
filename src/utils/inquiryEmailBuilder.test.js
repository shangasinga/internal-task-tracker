import { describe, expect, it } from 'vitest';
import { buildInquiryEmailHtml, buildInquiryEmailPlain, buildInquiryZapierPayload } from './inquiryEmailBuilder';

const row = {
  id: 'REQ-2026-000001',
  ticketNumber: 'REQ-2026-000001',
  requesterEmail: 'requester@example.com',
  description: 'Add a weekly report.',
  systems: ['Tracker'],
  department: 'Operations',
  createdAt: new Date('2026-11-03T08:00:00.000Z'),
};

describe('inquiry email', () => {
  it('includes the action-required banner when the checkbox is on', () => {
    const payload = buildInquiryZapierPayload(
      {
        inquirySubject: 'Need more detail',
        inquiryMessage: 'Please confirm the department.',
        inquiryReceivers: 'manager@example.com',
        actionRequired: true,
      },
      row,
      { email: 'member@example.com' }
    );

    expect(payload.to).toBe('requester@example.com');
    expect(payload.cc).toBe('manager@example.com');
    expect(payload.actionRequired).toBe('true');
    expect(payload.inquiryMessageHtml).toContain('Action required');
    expect(payload.inquiryMessageHtml).toContain('Please respond to this email');
    expect(payload.inquiryMessagePlain).toContain('ACTION REQUIRED');
    expect(payload.body_html).toContain('Action required');
  });

  it('omits the banner when the checkbox is off', () => {
    const html = buildInquiryEmailHtml({
      subject: 'Update',
      message: 'Thanks.',
      actionRequired: false,
    });
    const plain = buildInquiryEmailPlain({
      subject: 'Update',
      message: 'Thanks.',
      actionRequired: false,
    });
    expect(html).not.toContain('Action required');
    expect(plain).not.toContain('ACTION REQUIRED');
  });
});

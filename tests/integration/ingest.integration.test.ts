import { describe, expect, it } from 'vitest';
import { parseIngestBody } from '../../functions/src/ingestion.ts';
import { parseTicketNumber } from '@tracker/domain';

describe('form ingestion contract', () => {
  it('keeps description, department, and countries from the live question titles', () => {
    const payload = parseIngestBody({
      sourceResponseId: 'form-response-1',
      source: 'google_form',
      submittedAt: '2026-11-03T08:00:00.000Z',
      fields: {
        'What type of improvement would you like to request?': 'Workflow improvement',
        'Which systems are involved?': ['Tracker'],
        'Please describe the improvement needed': 'Add a report, then notify finance.',
        'Which department will this benefit most?': 'Operations',
        'Which country would the request be benefiting?': ['Nigeria', 'Kenya'],
        'Email Address': 'requester@example.com',
        Priority: 'high',
      },
    });

    expect(payload.fields.description).toBe('Add a report, then notify finance.');
    expect(payload.fields.department).toBe('Operations');
    expect(payload.fields.countries).toEqual(['Nigeria', 'Kenya']);
    expect(payload.fields.requesterEmail).toBe('requester@example.com');
    expect(payload.fields.requestType).toBe('Workflow improvement');
  });

  it('rejects a body with no response id', () => {
    expect(() => parseIngestBody({ fields: { description: 'x' } })).toThrow(
      /sourceResponseId/
    );
  });

  it('accepts only REQ-YYYY-###### document ids', () => {
    expect(parseTicketNumber('REQ-2026-000142')).toEqual({ year: 2026, sequence: 142 });
    expect(parseTicketNumber('SEED-REQ-2026-000001')).toBeNull();
    expect(parseTicketNumber('REQ-2026-142')).toBeNull();
  });
});

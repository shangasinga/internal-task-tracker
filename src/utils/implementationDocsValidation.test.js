import { describe, expect, it } from 'vitest';
import {
  hasImplementationDocumentation,
  normalizeImplementationDocumentation,
} from '../constants/implementationDocs';
import { validateImplementationDocumentation } from './implementationDocsValidation';

describe('additional implementation tools', () => {
  it('keeps Zendesk, Zapier, and Make and stores an extra tool', () => {
    const docs = normalizeImplementationDocumentation({
      zendesk: { used: true, sampleTicketId: '42' },
      additionalTools: [
        {
          tool: 'firebase',
          links: [{ label: 'Project', url: 'https://console.firebase.google.com/project/bms' }],
        },
        { tool: '', customSoftwareName: '', links: [{ label: '', url: '' }] },
      ],
    });

    expect(docs.zendesk.used).toBe(true);
    expect(docs.zendesk.sampleTicketId).toBe('42');
    expect(docs.zapier.used).toBe(false);
    expect(docs.make.used).toBe(false);
    expect(docs.additionalTools).toEqual([
      {
        tool: 'firebase',
        customSoftwareName: '',
        links: [{ label: 'Project', url: 'https://console.firebase.google.com/project/bms' }],
      },
    ]);
    expect(hasImplementationDocumentation(docs)).toBe(true);
  });

  it('requires a name when the tool is Other', () => {
    const result = validateImplementationDocumentation({
      additionalTools: [{ tool: 'other', customSoftwareName: '  ', links: [] }],
    });
    expect(result.isValid).toBe(false);
    expect(result.errors['additionalTools.0.customSoftwareName']).toMatch(/name/i);
  });

  it('rejects a link that is not http(s)', () => {
    const result = validateImplementationDocumentation({
      additionalTools: [
        {
          tool: 'apps_script',
          links: [{ label: 'Script', url: 'script.google.com/home' }],
        },
      ],
    });
    expect(result.isValid).toBe(false);
    expect(result.errors['additionalTools.0.links.0.url']).toMatch(/https/i);
  });

  it('accepts Apps Script with a labelled link', () => {
    const result = validateImplementationDocumentation({
      additionalTools: [
        {
          tool: 'apps_script',
          links: [{ label: 'Form adapter', url: 'https://script.google.com/home/projects/abc' }],
        },
      ],
    });
    expect(result.isValid).toBe(true);
    expect(result.normalized.additionalTools[0].tool).toBe('apps_script');
  });
});

import {
  IMPLEMENTATION_DOC_LIMITS,
  normalizeImplementationDocumentation,
  splitMultiValues,
} from '../constants/implementationDocs';

const URL_RE = /^https?:\/\/\S+$/i;

function checkUrls(label, value, errors, path) {
  const v = String(value || '').trim();
  if (!v) return;
  const parts = splitMultiValues(v);
  for (const part of parts) {
    if (!URL_RE.test(part)) {
      errors[path] = `${label}: each URL must start with http:// or https:// (one per line)`;
      return;
    }
  }
}

function checkMax(label, value, max, errors, path) {
  if (typeof value === 'string' && value.length > max) {
    errors[path] = `${label} cannot exceed ${max.toLocaleString()} characters`;
  }
}

/**
 * Validate implementation documentation.
 * Detail fields are optional; URL fields accept multiple http(s) URLs (one per line).
 * @returns {{ isValid: boolean, errors: Record<string, string>, normalized: object }}
 */
export function validateImplementationDocumentation(raw) {
  const normalized = normalizeImplementationDocumentation(raw);
  const errors = {};
  const L = IMPLEMENTATION_DOC_LIMITS;

  const platforms = [
    {
      key: 'zendesk',
      label: 'Zendesk',
      urls: [['ticketUrl', 'Zendesk Ticket URL(s)']],
      fields: [
        ['sampleTicketId', 'Sample Zendesk Ticket ID(s)'],
        ['workflowDescription', 'Zendesk Process Flow'],
        ['ticketUrl', 'Zendesk Ticket URL(s)'],
        ['triggerName', 'Trigger Name(s)'],
        ['automationName', 'Automation Name(s)'],
        ['slaName', 'SLA Name(s)'],
      ],
    },
    {
      key: 'zapier',
      label: 'Zapier',
      urls: [['zapUrl', 'Zap URL(s)']],
      fields: [
        ['sampleReferenceId', 'Sample Zapier Record / Reference ID(s)'],
        ['workflowDescription', 'Zapier Process Flow'],
        ['zapUrl', 'Zap URL(s)'],
        ['zapName', 'Zap Name(s)'],
        ['triggerName', 'Trigger Name(s)'],
        ['relevantStep', 'Relevant Step(s) / Action(s)'],
      ],
    },
    {
      key: 'make',
      label: 'Make',
      urls: [['scenarioUrl', 'Scenario URL(s)']],
      fields: [
        ['sampleReferenceId', 'Sample Make Record / Reference ID(s)'],
        ['workflowDescription', 'Make Process Flow'],
        ['scenarioUrl', 'Scenario URL(s)'],
        ['scenarioName', 'Scenario Name(s)'],
        ['triggerName', 'Trigger / Module Name(s)'],
        ['relevantModule', 'Relevant Module(s) / Step(s)'],
      ],
    },
  ];

  for (const platform of platforms) {
    const data = normalized[platform.key];
    if (typeof data.used !== 'boolean') {
      errors[`${platform.key}.used`] = `${platform.label}: used must be true or false`;
    }
    for (const [field, label] of platform.fields) {
      const max = L[field];
      if (max) checkMax(label, data[field], max, errors, `${platform.key}.${field}`);
    }
    for (const [field, label] of platform.urls) {
      checkUrls(label, data[field], errors, `${platform.key}.${field}`);
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    normalized,
  };
}

export function firstImplementationDocError(errors = {}) {
  const first = Object.values(errors)[0];
  return first || '';
}

/** Default / normalize helpers for completion implementation documentation. */

export const IMPLEMENTATION_PLATFORMS = ['zendesk', 'zapier', 'make'];

/** Tools recorded under the three platform cards. */
export const ADDITIONAL_TOOLS = [
  { value: 'sunkinghub', label: 'Sunkinghub' },
  { value: 'kazi', label: 'Kazi' },
  { value: 'apps_script', label: 'Apps Script' },
  { value: 'firebase', label: 'Firebase' },
  { value: 'other', label: 'Other' },
];

export const ADDITIONAL_TOOL_VALUES = ADDITIONAL_TOOLS.map((tool) => tool.value);
export const MAX_ADDITIONAL_TOOLS = 12;
export const MAX_TOOL_LINKS = 8;

/** Generous limits — platforms often need many URLs, names, and steps. */
export const IMPLEMENTATION_DOC_LIMITS = {
  sampleTicketId: 2000,
  sampleReferenceId: 2000,
  workflowDescription: 10000,
  ticketUrl: 5000,
  zapUrl: 5000,
  scenarioUrl: 5000,
  triggerName: 3000,
  automationName: 3000,
  slaName: 3000,
  zapName: 3000,
  relevantStep: 5000,
  scenarioName: 3000,
  relevantModule: 5000,
  customSoftwareName: 120,
  linkLabel: 200,
  linkUrl: 2000,
};

export const EMPTY_ZENDESK_DOCS = {
  used: false,
  sampleTicketId: '',
  workflowDescription: '',
  ticketUrl: '',
  triggerName: '',
  automationName: '',
  slaName: '',
};

export const EMPTY_ZAPIER_DOCS = {
  used: false,
  sampleReferenceId: '',
  workflowDescription: '',
  zapUrl: '',
  zapName: '',
  triggerName: '',
  relevantStep: '',
};

export const EMPTY_MAKE_DOCS = {
  used: false,
  sampleReferenceId: '',
  workflowDescription: '',
  scenarioUrl: '',
  scenarioName: '',
  triggerName: '',
  relevantModule: '',
};

export function emptyImplementationDocumentation() {
  return {
    zendesk: { ...EMPTY_ZENDESK_DOCS },
    zapier: { ...EMPTY_ZAPIER_DOCS },
    make: { ...EMPTY_MAKE_DOCS },
    additionalTools: [],
  };
}

export function additionalToolLabel(value) {
  return ADDITIONAL_TOOLS.find((tool) => tool.value === value)?.label || 'Tool';
}

function linkHasContent(link) {
  return Boolean(String(link?.label || '').trim() || String(link?.url || '').trim());
}

function normalizeToolEntry(raw) {
  const tool = ADDITIONAL_TOOL_VALUES.includes(raw?.tool) ? raw.tool : '';
  const links = (Array.isArray(raw?.links) ? raw.links : [])
    .slice(0, MAX_TOOL_LINKS)
    .map((link) => ({
      label: asStr(link?.label, L.linkLabel).trim(),
      url: asStr(link?.url, L.linkUrl).trim(),
    }))
    .filter(linkHasContent);
  return {
    tool,
    customSoftwareName: asStr(raw?.customSoftwareName, L.customSoftwareName).trim(),
    links,
  };
}

function toolEntryHasContent(entry) {
  return Boolean(entry.tool || entry.customSoftwareName || entry.links.length);
}

function asBool(value) {
  if (value === true || value === 'true' || value === 'yes' || value === 'Yes') return true;
  return false;
}

function asStr(value, max) {
  const s = value == null ? '' : String(value);
  if (max && s.length > max) return s.slice(0, max);
  return s;
}

const L = IMPLEMENTATION_DOC_LIMITS;

export function normalizeImplementationDocumentation(raw) {
  const base = emptyImplementationDocumentation();
  if (!raw || typeof raw !== 'object') return base;

  const z = raw.zendesk || {};
  const zap = raw.zapier || {};
  const m = raw.make || {};

  return {
    zendesk: {
      used: asBool(z.used),
      sampleTicketId: asStr(z.sampleTicketId, L.sampleTicketId),
      workflowDescription: asStr(z.workflowDescription, L.workflowDescription),
      ticketUrl: asStr(z.ticketUrl, L.ticketUrl),
      triggerName: asStr(z.triggerName, L.triggerName),
      automationName: asStr(z.automationName, L.automationName),
      slaName: asStr(z.slaName, L.slaName),
    },
    zapier: {
      used: asBool(zap.used),
      sampleReferenceId: asStr(zap.sampleReferenceId, L.sampleReferenceId),
      workflowDescription: asStr(zap.workflowDescription, L.workflowDescription),
      zapUrl: asStr(zap.zapUrl, L.zapUrl),
      zapName: asStr(zap.zapName, L.zapName),
      triggerName: asStr(zap.triggerName, L.triggerName),
      relevantStep: asStr(zap.relevantStep, L.relevantStep),
    },
    make: {
      used: asBool(m.used),
      sampleReferenceId: asStr(m.sampleReferenceId, L.sampleReferenceId),
      workflowDescription: asStr(m.workflowDescription, L.workflowDescription),
      scenarioUrl: asStr(m.scenarioUrl, L.scenarioUrl),
      scenarioName: asStr(m.scenarioName, L.scenarioName),
      triggerName: asStr(m.triggerName, L.triggerName),
      relevantModule: asStr(m.relevantModule, L.relevantModule),
    },
    additionalTools: (Array.isArray(raw.additionalTools) ? raw.additionalTools : [])
      .slice(0, MAX_ADDITIONAL_TOOLS)
      .map(normalizeToolEntry)
      .filter(toolEntryHasContent),
  };
}

/** True if the user has recorded any platform decision or detail. */
export function hasImplementationDocumentation(docs) {
  const d = normalizeImplementationDocumentation(docs);
  const platformRecorded = IMPLEMENTATION_PLATFORMS.some((key) => {
    const p = d[key];
    if (p.used) return true;
    return Object.entries(p).some(([k, v]) => k !== 'used' && String(v || '').trim());
  });
  return platformRecorded || (d.additionalTools || []).length > 0;
}

/** Split multi-value text (newline or comma separated). */
export function splitMultiValues(value) {
  return String(value || '')
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

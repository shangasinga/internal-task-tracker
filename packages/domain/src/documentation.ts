import type { AutomationDocumentation, SoftwareUsage } from '@tracker/contracts';

const URL_RE = /^https?:\/\/\S+$/i;

export function validateSoftwareUsage(entry: SoftwareUsage): string | null {
  if (!entry?.tool) return 'Each software entry requires a tool';
  if (entry.tool === 'other' && !String(entry.customSoftwareName || '').trim()) {
    return 'Other requires a custom software name';
  }
  const links = entry.links || [];
  if (!links.length) return `${entry.tool}: at least one labelled link is required`;
  for (const link of links) {
    if (!String(link.label || '').trim()) return `${entry.tool}: each link needs a label`;
    if (!URL_RE.test(String(link.url || '').trim())) {
      return `${entry.tool}: each link must be a valid http(s) URL`;
    }
  }
  return null;
}

/** Solved documentation gate (README §3.6). */
export function validateAutomationDocumentation(
  doc: AutomationDocumentation | null | undefined
): string | null {
  if (!doc) return 'Implementation documentation is required before Solved';
  const software = doc.softwareUsed || [];
  if (!software.length) return 'Select at least one software used';
  for (const entry of software) {
    const err = validateSoftwareUsage(entry);
    if (err) return err;
  }
  if (!URL_RE.test(String(doc.googleDocUrl || '').trim())) {
    return 'A Google Docs documentation link is required';
  }
  if (!doc.accessConfirmed) {
    return 'Confirm that relevant team members have document access';
  }
  if (!String(doc.processOwnerEmail || '').trim()) {
    return 'Process owner email is required';
  }
  return null;
}

export function isDocumentationComplete(
  doc: AutomationDocumentation | null | undefined
): boolean {
  return validateAutomationDocumentation(doc) === null;
}

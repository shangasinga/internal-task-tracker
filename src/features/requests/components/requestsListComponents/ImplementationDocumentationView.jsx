import {
  additionalToolLabel,
  hasImplementationDocumentation,
  normalizeImplementationDocumentation,
  splitMultiValues,
} from '../../../../constants/implementationDocs';

function LinkList({ href, fallbackLabel = 'Open link' }) {
  const urls = splitMultiValues(href).filter((u) => /^https?:\/\//i.test(u));
  if (!urls.length) {
    const text = String(href || '').trim();
    if (!text) return <span className="text-slate-500">—</span>;
    return <span className="text-slate-800 break-words whitespace-pre-wrap">{text}</span>;
  }
  return (
    <ul className="space-y-1">
      {urls.map((url, i) => (
        <li key={`${url}-${i}`}>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-amber-800 font-medium hover:underline break-all"
          >
            {urls.length === 1 ? fallbackLabel : `${fallbackLabel} ${i + 1}`}
          </a>
        </li>
      ))}
    </ul>
  );
}

function Row({ label, value }) {
  if (value == null || String(value).trim() === '') return null;
  return (
    <div className="grid grid-cols-[110px_1fr] gap-2 text-sm">
      <span className="text-slate-500">{label}</span>
      <span className="text-slate-800 break-words whitespace-pre-wrap">{value}</span>
    </div>
  );
}

function PlatformView({ title, used, children }) {
  return (
    <div className="rounded-xl border border-slate-100 p-4 space-y-2">
      <div className="flex items-center gap-2">
        <h4 className="text-sm font-semibold text-slate-800">{title}</h4>
        <span
          className={`badge text-[10px] ${
            used
              ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-100'
              : 'bg-slate-50 text-slate-500 ring-1 ring-slate-100'
          }`}
        >
          {used ? 'Used' : 'Not used'}
        </span>
      </div>
      {used ? <div className="space-y-1.5 pt-1">{children}</div> : null}
    </div>
  );
}

/**
 * Read-only implementation documentation for completed tasks.
 */
export default function ImplementationDocumentationView({ value, compactEmpty = false }) {
  const docs = normalizeImplementationDocumentation(value);

  if (compactEmpty && !hasImplementationDocumentation(docs)) {
    return (
      <p className="text-sm text-slate-400 italic">No implementation documentation recorded yet.</p>
    );
  }

  return (
    <div className="space-y-3">
      <div>
        <h3 className="section-label !mb-1">Implementation Documentation</h3>
        <p className="text-xs text-slate-500 mb-3">
          Technical record of how this completed task was implemented.
        </p>
      </div>

      <PlatformView title="Zendesk" used={docs.zendesk.used}>
        <Row label="Sample ticket" value={docs.zendesk.sampleTicketId} />
        <Row label="Workflow" value={docs.zendesk.workflowDescription} />
        <Row label="Trigger" value={docs.zendesk.triggerName} />
        <Row label="Automation" value={docs.zendesk.automationName} />
        <Row label="SLA" value={docs.zendesk.slaName} />
        {docs.zendesk.ticketUrl && (
          <div className="grid grid-cols-[110px_1fr] gap-2 text-sm">
            <span className="text-slate-500">Ticket</span>
            <LinkList href={docs.zendesk.ticketUrl} fallbackLabel="Open ticket" />
          </div>
        )}
      </PlatformView>

      <PlatformView title="Zapier" used={docs.zapier.used}>
        <Row label="Sample ref" value={docs.zapier.sampleReferenceId} />
        <Row label="Workflow" value={docs.zapier.workflowDescription} />
        <Row label="Zap name" value={docs.zapier.zapName} />
        <Row label="Trigger" value={docs.zapier.triggerName} />
        <Row label="Step" value={docs.zapier.relevantStep} />
        {docs.zapier.zapUrl && (
          <div className="grid grid-cols-[110px_1fr] gap-2 text-sm">
            <span className="text-slate-500">Zap</span>
            <LinkList href={docs.zapier.zapUrl} fallbackLabel="Open Zap" />
          </div>
        )}
      </PlatformView>

      <PlatformView title="Make" used={docs.make.used}>
        <Row label="Sample ref" value={docs.make.sampleReferenceId} />
        <Row label="Workflow" value={docs.make.workflowDescription} />
        <Row label="Scenario" value={docs.make.scenarioName} />
        <Row label="Trigger" value={docs.make.triggerName} />
        <Row label="Module" value={docs.make.relevantModule} />
        {docs.make.scenarioUrl && (
          <div className="grid grid-cols-[110px_1fr] gap-2 text-sm">
            <span className="text-slate-500">Scenario</span>
            <LinkList href={docs.make.scenarioUrl} fallbackLabel="Open scenario" />
          </div>
        )}
      </PlatformView>

      {(docs.additionalTools || []).length > 0 && (
        <div className="rounded-xl border border-slate-100 p-4 space-y-3">
          <h4 className="text-sm font-semibold text-slate-800">Other tools</h4>
          {docs.additionalTools.map((entry, index) => (
            <div key={`${entry.tool}-${index}`} className="space-y-1.5">
              <p className="text-sm font-medium text-slate-800">
                {entry.tool === 'other'
                  ? entry.customSoftwareName || 'Other'
                  : additionalToolLabel(entry.tool)}
              </p>
              {entry.links.map((link, linkIndex) => (
                <div key={`${link.url}-${linkIndex}`} className="grid grid-cols-[110px_1fr] gap-2 text-sm">
                  <span className="text-slate-500">{link.label || 'Link'}</span>
                  <LinkList href={link.url} fallbackLabel={link.label || 'Open link'} />
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

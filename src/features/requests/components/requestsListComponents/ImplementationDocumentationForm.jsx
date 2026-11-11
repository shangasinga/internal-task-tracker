import SegmentedTabs from '../../../../components/shared/SegmentedTabs';
import {
  ADDITIONAL_TOOLS,
  IMPLEMENTATION_DOC_LIMITS as L,
  MAX_ADDITIONAL_TOOLS,
  MAX_TOOL_LINKS,
} from '../../../../constants/implementationDocs';

const YES_NO = [
  { id: 'yes', label: 'Yes' },
  { id: 'no', label: 'No' },
];

const MULTI_HINT = 'One per line if there are several.';

function Field({ label, children, hint }) {
  return (
    <div>
      <label className="section-label">{label}</label>
      {children}
      {hint && <p className="text-[11px] text-slate-400 mt-1">{hint}</p>}
    </div>
  );
}

function MultiText({
  value,
  onChange,
  disabled,
  maxLength,
  rows = 3,
  placeholder,
}) {
  return (
    <textarea
      rows={rows}
      className="form-input resize-y min-h-[72px]"
      value={value}
      disabled={disabled}
      maxLength={maxLength}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

function CharCount({ value, max }) {
  const len = String(value || '').length;
  return (
    <span className="text-[10px] text-slate-400 tabular-nums float-right mt-0.5">
      {len.toLocaleString()} / {max.toLocaleString()}
    </span>
  );
}

function PlatformBlock({ title, used, onUsedChange, children, disabled }) {
  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50/40 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-slate-800">{title}</h4>
        <div className="min-w-[140px]">
          <SegmentedTabs
            tabs={YES_NO}
            active={used ? 'yes' : 'no'}
            onChange={(id) => !disabled && onUsedChange(id === 'yes')}
          />
        </div>
      </div>
      <p className="text-xs text-slate-500">
        Did you use {title} in setting up this automation?
      </p>
      {used && <div className="space-y-3 pt-1">{children}</div>}
    </div>
  );
}

/**
 * Editable implementation documentation (Zendesk / Zapier / Make).
 * Multi-value fields use textareas so many URLs/names/steps can be listed.
 */
export default function ImplementationDocumentationForm({
  value,
  onChange,
  disabled = false,
  errors = {},
}) {
  const docs = value;

  const patchPlatform = (platform, patch) => {
    onChange({
      ...docs,
      [platform]: { ...docs[platform], ...patch },
    });
  };

  const fieldError = (path) =>
    errors[path] ? (
      <span className="text-xs text-red-500 mt-1 block">{errors[path]}</span>
    ) : null;

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-slate-800">Implementation Documentation</h3>
        <p className="text-xs text-slate-500 mt-0.5">
          Record how this was built. Zendesk, Zapier, and Make stay in the cards below.
          Add Sunkinghub, Kazi, Apps Script, Firebase, or another tool when the work used them.
          Detail fields are optional.
        </p>
      </div>

      <PlatformBlock
        title="Zendesk"
        used={docs.zendesk.used}
        disabled={disabled}
        onUsedChange={(used) => patchPlatform('zendesk', { used })}
      >
        <Field label="Sample Zendesk Ticket ID(s)" hint={MULTI_HINT}>
          <MultiText
            value={docs.zendesk.sampleTicketId}
            disabled={disabled}
            maxLength={L.sampleTicketId}
            rows={2}
            placeholder="123456"
            onChange={(v) => patchPlatform('zendesk', { sampleTicketId: v })}
          />
          <CharCount value={docs.zendesk.sampleTicketId} max={L.sampleTicketId} />
          {fieldError('zendesk.sampleTicketId')}
        </Field>
        <Field label="Zendesk Process Flow / Workflow Description">
          <MultiText
            value={docs.zendesk.workflowDescription}
            disabled={disabled}
            maxLength={L.workflowDescription}
            rows={5}
            placeholder="Trigger → automation → final action…"
            onChange={(v) => patchPlatform('zendesk', { workflowDescription: v })}
          />
          <CharCount value={docs.zendesk.workflowDescription} max={L.workflowDescription} />
          {fieldError('zendesk.workflowDescription')}
        </Field>
        <Field label="Zendesk Ticket URL(s)" hint={`${MULTI_HINT} Each must start with https://`}>
          <MultiText
            value={docs.zendesk.ticketUrl}
            disabled={disabled}
            maxLength={L.ticketUrl}
            rows={3}
            placeholder="https://…"
            onChange={(v) => patchPlatform('zendesk', { ticketUrl: v })}
          />
          <CharCount value={docs.zendesk.ticketUrl} max={L.ticketUrl} />
          {fieldError('zendesk.ticketUrl')}
        </Field>
        <Field label="Trigger Name(s)" hint={MULTI_HINT}>
          <MultiText
            value={docs.zendesk.triggerName}
            disabled={disabled}
            maxLength={L.triggerName}
            rows={2}
            onChange={(v) => patchPlatform('zendesk', { triggerName: v })}
          />
          <CharCount value={docs.zendesk.triggerName} max={L.triggerName} />
          {fieldError('zendesk.triggerName')}
        </Field>
        <Field label="Automation Name(s)" hint={MULTI_HINT}>
          <MultiText
            value={docs.zendesk.automationName}
            disabled={disabled}
            maxLength={L.automationName}
            rows={2}
            onChange={(v) => patchPlatform('zendesk', { automationName: v })}
          />
          <CharCount value={docs.zendesk.automationName} max={L.automationName} />
          {fieldError('zendesk.automationName')}
        </Field>
        <Field label="SLA Name(s)" hint={MULTI_HINT}>
          <MultiText
            value={docs.zendesk.slaName}
            disabled={disabled}
            maxLength={L.slaName}
            rows={2}
            onChange={(v) => patchPlatform('zendesk', { slaName: v })}
          />
          <CharCount value={docs.zendesk.slaName} max={L.slaName} />
          {fieldError('zendesk.slaName')}
        </Field>
      </PlatformBlock>

      <PlatformBlock
        title="Zapier"
        used={docs.zapier.used}
        disabled={disabled}
        onUsedChange={(used) => patchPlatform('zapier', { used })}
      >
        <Field label="Sample Zapier Record / Reference ID(s)" hint={MULTI_HINT}>
          <MultiText
            value={docs.zapier.sampleReferenceId}
            disabled={disabled}
            maxLength={L.sampleReferenceId}
            rows={2}
            onChange={(v) => patchPlatform('zapier', { sampleReferenceId: v })}
          />
          <CharCount value={docs.zapier.sampleReferenceId} max={L.sampleReferenceId} />
          {fieldError('zapier.sampleReferenceId')}
        </Field>
        <Field label="Zapier Process Flow / Workflow Description">
          <MultiText
            value={docs.zapier.workflowDescription}
            disabled={disabled}
            maxLength={L.workflowDescription}
            rows={5}
            placeholder="What triggers the Zap, steps, systems, final output…"
            onChange={(v) => patchPlatform('zapier', { workflowDescription: v })}
          />
          <CharCount value={docs.zapier.workflowDescription} max={L.workflowDescription} />
          {fieldError('zapier.workflowDescription')}
        </Field>
        <Field label="Zap URL(s)" hint={`${MULTI_HINT} Each must start with https://`}>
          <MultiText
            value={docs.zapier.zapUrl}
            disabled={disabled}
            maxLength={L.zapUrl}
            rows={4}
            placeholder={'https://zapier.com/…\nhttps://zapier.com/…'}
            onChange={(v) => patchPlatform('zapier', { zapUrl: v })}
          />
          <CharCount value={docs.zapier.zapUrl} max={L.zapUrl} />
          {fieldError('zapier.zapUrl')}
        </Field>
        <Field label="Zap Name(s)" hint={MULTI_HINT}>
          <MultiText
            value={docs.zapier.zapName}
            disabled={disabled}
            maxLength={L.zapName}
            rows={3}
            onChange={(v) => patchPlatform('zapier', { zapName: v })}
          />
          <CharCount value={docs.zapier.zapName} max={L.zapName} />
          {fieldError('zapier.zapName')}
        </Field>
        <Field label="Trigger Name(s)" hint={MULTI_HINT}>
          <MultiText
            value={docs.zapier.triggerName}
            disabled={disabled}
            maxLength={L.triggerName}
            rows={2}
            onChange={(v) => patchPlatform('zapier', { triggerName: v })}
          />
          <CharCount value={docs.zapier.triggerName} max={L.triggerName} />
          {fieldError('zapier.triggerName')}
        </Field>
        <Field label="Relevant Step(s) / Action(s)" hint={MULTI_HINT}>
          <MultiText
            value={docs.zapier.relevantStep}
            disabled={disabled}
            maxLength={L.relevantStep}
            rows={4}
            onChange={(v) => patchPlatform('zapier', { relevantStep: v })}
          />
          <CharCount value={docs.zapier.relevantStep} max={L.relevantStep} />
          {fieldError('zapier.relevantStep')}
        </Field>
      </PlatformBlock>

      <PlatformBlock
        title="Make"
        used={docs.make.used}
        disabled={disabled}
        onUsedChange={(used) => patchPlatform('make', { used })}
      >
        <Field label="Sample Make Record / Reference ID(s)" hint={MULTI_HINT}>
          <MultiText
            value={docs.make.sampleReferenceId}
            disabled={disabled}
            maxLength={L.sampleReferenceId}
            rows={2}
            onChange={(v) => patchPlatform('make', { sampleReferenceId: v })}
          />
          <CharCount value={docs.make.sampleReferenceId} max={L.sampleReferenceId} />
          {fieldError('make.sampleReferenceId')}
        </Field>
        <Field label="Make Process Flow / Workflow Description">
          <MultiText
            value={docs.make.workflowDescription}
            disabled={disabled}
            maxLength={L.workflowDescription}
            rows={5}
            placeholder="Scenario trigger → modules → outcome…"
            onChange={(v) => patchPlatform('make', { workflowDescription: v })}
          />
          <CharCount value={docs.make.workflowDescription} max={L.workflowDescription} />
          {fieldError('make.workflowDescription')}
        </Field>
        <Field label="Scenario URL(s)" hint={`${MULTI_HINT} Each must start with https://`}>
          <MultiText
            value={docs.make.scenarioUrl}
            disabled={disabled}
            maxLength={L.scenarioUrl}
            rows={4}
            placeholder={'https://www.make.com/…\nhttps://www.make.com/…'}
            onChange={(v) => patchPlatform('make', { scenarioUrl: v })}
          />
          <CharCount value={docs.make.scenarioUrl} max={L.scenarioUrl} />
          {fieldError('make.scenarioUrl')}
        </Field>
        <Field label="Scenario Name(s)" hint={MULTI_HINT}>
          <MultiText
            value={docs.make.scenarioName}
            disabled={disabled}
            maxLength={L.scenarioName}
            rows={3}
            onChange={(v) => patchPlatform('make', { scenarioName: v })}
          />
          <CharCount value={docs.make.scenarioName} max={L.scenarioName} />
          {fieldError('make.scenarioName')}
        </Field>
        <Field label="Trigger / Module Name(s)" hint={MULTI_HINT}>
          <MultiText
            value={docs.make.triggerName}
            disabled={disabled}
            maxLength={L.triggerName}
            rows={2}
            onChange={(v) => patchPlatform('make', { triggerName: v })}
          />
          <CharCount value={docs.make.triggerName} max={L.triggerName} />
          {fieldError('make.triggerName')}
        </Field>
        <Field label="Relevant Module(s) / Step(s)" hint={MULTI_HINT}>
          <MultiText
            value={docs.make.relevantModule}
            disabled={disabled}
            maxLength={L.relevantModule}
            rows={4}
            onChange={(v) => patchPlatform('make', { relevantModule: v })}
          />
          <CharCount value={docs.make.relevantModule} max={L.relevantModule} />
          {fieldError('make.relevantModule')}
        </Field>
      </PlatformBlock>

      <AdditionalTools
        tools={docs.additionalTools || []}
        disabled={disabled}
        errors={errors}
        onChange={(additionalTools) => onChange({ ...docs, additionalTools })}
      />
    </div>
  );
}

function emptyToolRow() {
  return { tool: '', customSoftwareName: '', links: [] };
}

function AdditionalTools({ tools, disabled, errors, onChange }) {
  const update = (index, patch) => {
    onChange(tools.map((entry, i) => (i === index ? { ...entry, ...patch } : entry)));
  };

  const updateLink = (index, linkIndex, patch) => {
    const links = (tools[index].links || []).map((link, i) =>
      i === linkIndex ? { ...link, ...patch } : link
    );
    update(index, { links });
  };

  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50/40 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-slate-800">Other tools</h4>
        <button
          type="button"
          className="btn-secondary"
          disabled={disabled || tools.length >= MAX_ADDITIONAL_TOOLS}
          onClick={() => onChange([...tools, emptyToolRow()])}
        >
          Add tool
        </button>
      </div>
      <p className="text-xs text-slate-500">
        Use this for Sunkinghub, Kazi, Apps Script, Firebase, or any other software.
        Other needs a name. A link needs a label and an https address.
      </p>
      {errors.additionalTools && (
        <span className="text-xs text-red-500 block">{errors.additionalTools}</span>
      )}
      {tools.map((entry, index) => (
        <div key={index} className="rounded-lg border border-slate-200 bg-white p-3 space-y-3">
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-[12rem] flex-1">
              <label className="section-label">Tool</label>
              <select
                className="form-input"
                value={entry.tool}
                disabled={disabled}
                onChange={(e) => update(index, { tool: e.target.value })}
              >
                <option value="">Choose a tool</option>
                {ADDITIONAL_TOOLS.map((tool) => (
                  <option key={tool.value} value={tool.value}>
                    {tool.label}
                  </option>
                ))}
              </select>
              {errors[`additionalTools.${index}.tool`] && (
                <span className="text-xs text-red-500 mt-1 block">
                  {errors[`additionalTools.${index}.tool`]}
                </span>
              )}
            </div>
            <button
              type="button"
              className="btn-secondary"
              disabled={disabled}
              onClick={() => onChange(tools.filter((_, i) => i !== index))}
            >
              Remove
            </button>
          </div>
          {entry.tool === 'other' && (
            <Field label="Software name">
              <input
                className="form-input"
                value={entry.customSoftwareName}
                disabled={disabled}
                maxLength={L.customSoftwareName}
                placeholder="Name of the software"
                onChange={(e) => update(index, { customSoftwareName: e.target.value })}
              />
              {errors[`additionalTools.${index}.customSoftwareName`] && (
                <span className="text-xs text-red-500 mt-1 block">
                  {errors[`additionalTools.${index}.customSoftwareName`]}
                </span>
              )}
            </Field>
          )}
          {(entry.links || []).map((link, linkIndex) => (
            <div key={linkIndex} className="grid grid-cols-1 sm:grid-cols-[1fr_1.4fr_auto] gap-2 items-end">
              <Field label="Link label">
                <input
                  className="form-input"
                  value={link.label}
                  disabled={disabled}
                  maxLength={L.linkLabel}
                  placeholder="Script project"
                  onChange={(e) => updateLink(index, linkIndex, { label: e.target.value })}
                />
                {errors[`additionalTools.${index}.links.${linkIndex}.label`] && (
                  <span className="text-xs text-red-500 mt-1 block">
                    {errors[`additionalTools.${index}.links.${linkIndex}.label`]}
                  </span>
                )}
              </Field>
              <Field label="Link URL">
                <input
                  className="form-input"
                  value={link.url}
                  disabled={disabled}
                  maxLength={L.linkUrl}
                  placeholder="https://"
                  onChange={(e) => updateLink(index, linkIndex, { url: e.target.value })}
                />
                {errors[`additionalTools.${index}.links.${linkIndex}.url`] && (
                  <span className="text-xs text-red-500 mt-1 block">
                    {errors[`additionalTools.${index}.links.${linkIndex}.url`]}
                  </span>
                )}
              </Field>
              <button
                type="button"
                className="btn-secondary"
                disabled={disabled}
                onClick={() =>
                  update(index, {
                    links: entry.links.filter((_, i) => i !== linkIndex),
                  })
                }
              >
                Remove link
              </button>
            </div>
          ))}
          <button
            type="button"
            className="btn-secondary"
            disabled={disabled || (entry.links || []).length >= MAX_TOOL_LINKS}
            onClick={() => update(index, { links: [...(entry.links || []), { label: '', url: '' }] })}
          >
            Add link
          </button>
        </div>
      ))}
    </div>
  );
}

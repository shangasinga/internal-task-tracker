import PageHeader from './PageHeader';

/** Shared shell for create/edit forms */
export default function FormPageShell({
  title,
  subtitle,
  backTo,
  backLabel = 'Back',
  success,
  error,
  children,
  footer,
}) {
  return (
    <div className="space-y-6 max-w-4xl">
      <PageHeader title={title} subtitle={subtitle}>
        {backTo && (
          <a href={backTo} className="btn-secondary">
            {backLabel}
          </a>
        )}
      </PageHeader>

      {(success || error) && (
        <div className="space-y-2">
          {success && <div className="alert-success">{success}</div>}
          {error && <div className="alert-error">{error}</div>}
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 bg-gradient-to-r from-slate-50/80 to-white">
          <h2 className="text-sm font-bold text-slate-900 tracking-tight">Details</h2>
        </div>
        <div className="p-5 sm:p-6">{children}</div>
        {footer && (
          <div className="px-5 sm:px-6 py-4 border-t border-slate-100 bg-slate-50/50 flex flex-wrap justify-end gap-2">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

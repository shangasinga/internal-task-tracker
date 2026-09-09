import { Link } from 'react-router-dom';

export default function PageHeader({ title, subtitle, actionLabel, actionTo, onAction, children }) {
  return (
    <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-8">
      <div className="min-w-0">
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="page-subtitle">{subtitle}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
        {children}
        {actionLabel && actionTo && (
          <Link to={actionTo} className="btn-primary">
            {actionLabel}
          </Link>
        )}
        {actionLabel && onAction && !actionTo && (
          <button type="button" onClick={onAction} className="btn-primary">
            {actionLabel}
          </button>
        )}
      </div>
    </div>
  );
}

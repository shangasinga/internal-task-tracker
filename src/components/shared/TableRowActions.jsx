import { EllipsisVerticalIcon, PencilSquareIcon, EyeIcon } from '@heroicons/react/24/outline';

export default function TableRowActions({ onEdit, onView, onArchive, editLabel = 'Edit', viewLabel = 'View', archiveLabel = 'Archive' }) {
  return (
    <div className="flex items-center justify-end gap-1">
      {onView && (
        <button type="button" onClick={onView} className="table-action-btn" title={viewLabel}>
          <EyeIcon className="h-4 w-4" />
          <span className="sr-only">{viewLabel}</span>
        </button>
      )}
      {onEdit && (
        <button type="button" onClick={onEdit} className="table-action-btn table-action-btn-primary" title={editLabel}>
          <PencilSquareIcon className="h-4 w-4" />
          <span className="sr-only">{editLabel}</span>
        </button>
      )}
      {onArchive && (
        <button type="button" onClick={onArchive} className="table-action-btn table-action-btn-danger text-xs px-2" title={archiveLabel}>
          {archiveLabel}
        </button>
      )}
    </div>
  );
}

export function TableActionsMenu({ isOpen, onToggle, actions, onAction }) {
  return (
    <div className="relative text-right">
      <button type="button" onClick={onToggle} className="table-action-btn">
        <EllipsisVerticalIcon className="h-5 w-5 text-slate-500" />
      </button>
      {isOpen && (
        <div className="absolute right-0 mt-1 w-44 bg-white border border-slate-200 rounded-lg shadow-lg z-20 py-1">
          {actions.map((action) => (
            <button
              key={action}
              type="button"
              onClick={() => onAction(action)}
              className="w-full text-left px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
            >
              {action}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

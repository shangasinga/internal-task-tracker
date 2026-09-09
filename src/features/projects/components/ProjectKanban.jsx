import { useMemo, useState } from 'react';
import { WP_STATUSES, normalizeWpStatus } from '../../../constants/workPackageConstants';

/**
 * Kanban board — client columns from one work-package list.
 * Drag card onto a column to change status (single write via parent).
 */
export default function ProjectKanban({
  workPackages = [],
  onMove,
  savingId,
}) {
  const [draggingId, setDraggingId] = useState(null);
  const [overColumn, setOverColumn] = useState(null);

  const columns = useMemo(() => {
    const map = {};
    WP_STATUSES.forEach((s) => {
      map[s.value] = [];
    });
    workPackages.forEach((wp) => {
      const status = normalizeWpStatus(wp.status);
      if (!map[status]) map[status] = [];
      map[status].push(wp);
    });
    return map;
  }, [workPackages]);

  const handleDrop = async (status) => {
    setOverColumn(null);
    if (!draggingId) return;
    const wp = workPackages.find((w) => w.id === draggingId);
    setDraggingId(null);
    if (!wp || normalizeWpStatus(wp.status) === status) return;
    await onMove?.(wp, status);
  };

  return (
    <div className="kanban-board">
      {WP_STATUSES.map((col) => (
        <div
          key={col.value}
          className={`kanban-column ${overColumn === col.value ? 'kanban-column-over' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setOverColumn(col.value);
          }}
          onDragLeave={() => setOverColumn((c) => (c === col.value ? null : c))}
          onDrop={(e) => {
            e.preventDefault();
            handleDrop(col.value);
          }}
        >
          <div className="kanban-column-header">
            <span>{col.label}</span>
            <span className="kanban-count">{columns[col.value]?.length || 0}</span>
          </div>
          <div className="kanban-column-body">
            {(columns[col.value] || []).map((wp) => (
              <div
                key={`${wp._sourceCollection}-${wp.id}`}
                draggable
                onDragStart={() => setDraggingId(wp.id)}
                onDragEnd={() => {
                  setDraggingId(null);
                  setOverColumn(null);
                }}
                className={`kanban-card ${savingId === wp.id ? 'opacity-60' : ''} ${
                  draggingId === wp.id ? 'kanban-card-dragging' : ''
                }`}
              >
                <p className="text-sm font-semibold text-slate-900 leading-snug">{wp.title}</p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    {wp.type || 'Task'}
                  </span>
                  <span className="badge-priority text-[10px]">{wp.priority}</span>
                </div>
                <p className="mt-2 text-[11px] text-slate-500 truncate">
                  {(wp.assignees?.[0] || 'Unassigned').split('@')[0]}
                </p>
              </div>
            ))}
            {!columns[col.value]?.length && (
              <p className="text-xs text-slate-400 text-center py-6">Drop here</p>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

import StatusBadge from '../../../components/shared/StatusBadge';
import { WP_TYPES } from '../../../constants/workPackageConstants';

function typeBadge(type) {
  const t = type || 'Task';
  const styles = {
    Task: 'bg-slate-100 text-slate-700',
    Milestone: 'bg-amber-50 text-amber-800',
    Deliverable: 'bg-sky-50 text-sky-800',
  };
  return styles[t] || styles.Task;
}

export default function WorkPackageTable({
  workPackages = [],
  phases = [],
  onStatusChange,
  loading,
}) {
  const phaseName = (id) =>
    phases.find((p) => p.id === id)?.phaseName || (id ? '—' : 'Unassigned');

  if (loading) {
    return (
      <div className="space-y-2 p-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-12 bg-slate-50 animate-pulse rounded-xl" />
        ))}
      </div>
    );
  }

  if (!workPackages.length) {
    return (
      <p className="text-sm text-slate-400 text-center py-12">
        No work packages yet. Create one from Project tasks or convert an intake item.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200/80">
      <table className="data-table text-sm">
        <thead>
          <tr>
            <th>Title</th>
            <th>Type</th>
            <th>Phase</th>
            <th>Assignee</th>
            <th>Priority</th>
            <th>Status</th>
            <th>Due</th>
          </tr>
        </thead>
        <tbody>
          {workPackages.map((wp) => (
            <tr key={`${wp._sourceCollection}-${wp.id}`}>
              <td>
                <p className="font-semibold text-slate-900">{wp.title}</p>
                {wp.description && (
                  <p className="text-xs text-slate-400 truncate max-w-[220px] mt-0.5">
                    {wp.description}
                  </p>
                )}
              </td>
              <td>
                <span className={`inline-flex px-2 py-0.5 rounded-md text-xs font-semibold ${typeBadge(wp.type)}`}>
                  {WP_TYPES.find((t) => t.value === wp.type)?.label || wp.type}
                </span>
              </td>
              <td className="text-slate-600 text-xs">{phaseName(wp.phaseId)}</td>
              <td className="text-slate-600 text-xs">
                {(wp.assignees?.[0] || 'Unassigned').split('@')[0]}
              </td>
              <td>
                <span className="badge-priority">{wp.priority}</span>
              </td>
              <td>
                {onStatusChange ? (
                  <select
                    className="form-input py-1 text-xs min-w-[7.5rem]"
                    value={wp.status}
                    onChange={(e) => onStatusChange(wp, e.target.value)}
                  >
                    {['Open', 'In-Progress', 'In-Review', 'Completed'].map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                ) : (
                  <StatusBadge status={wp.status} />
                )}
              </td>
              <td className="text-slate-500 text-xs whitespace-nowrap">
                {wp.dueDate
                  ? String(wp.dueDate).slice?.(0, 10) || '—'
                  : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

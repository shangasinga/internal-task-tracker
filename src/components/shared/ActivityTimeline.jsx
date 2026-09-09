import { formatTimestamp } from '../../utils/statusHelpers';

const TYPE_LABELS = {
  assignment: 'Assigned',
  status_update: 'Status changed',
  inquiry: 'Inquiry sent',
  implementation_docs_updated: 'Documentation updated',
};

function describeActivity(item) {
  if (item.type === 'assignment') {
    return `Assigned to ${item.assigned_to || '—'}`;
  }
  if (item.type === 'status_update') {
    return `${item.fromStatus || '—'} → ${item.toStatus || '—'}`;
  }
  if (item.type === 'inquiry') {
    return item.subject ? `Inquiry: ${item.subject}` : 'Inquiry sent to requestor';
  }
  if (item.type === 'implementation_docs_updated') {
    return 'Implementation documentation saved';
  }
  return item.type || 'Activity';
}

export default function ActivityTimeline({ items = [], loading }) {
  if (loading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="flex gap-3 animate-pulse">
            <div className="h-2 w-2 rounded-full bg-slate-200 mt-2 shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="h-3 bg-slate-100 rounded w-3/4" />
              <div className="h-2 bg-slate-50 rounded w-1/2" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (!items.length) {
    return (
      <p className="text-sm text-slate-400 py-4 text-center rounded-xl border border-dashed border-slate-200">
        No activity yet — assign or update status to start the trail.
      </p>
    );
  }

  return (
    <ol className="activity-timeline">
      {items.map((item, idx) => (
        <li key={item.id || idx} className="activity-timeline-item">
          <div className="activity-timeline-dot" />
          <div className="min-w-0 flex-1 pb-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              {TYPE_LABELS[item.type] || item.type || 'Event'}
            </p>
            <p className="text-sm font-medium text-slate-800 mt-0.5">{describeActivity(item)}</p>
            <p className="text-xs text-slate-500 mt-1">
              {item.user || item.assigned_by || 'System'}
              {item.timestamp ? ` · ${formatTimestamp(item.timestamp)}` : ''}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}

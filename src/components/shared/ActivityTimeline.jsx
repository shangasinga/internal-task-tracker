import { formatTimestamp } from '../../utils/statusHelpers';
import { assigneeLabel } from '../../utils/requestUtils';
import { statusToDisplay } from '../../constants/taskConstants';
import { displayText } from '../../utils/displayText';

const TYPE_LABELS = {
  created: 'Received',
  assignment: 'Assigned',
  reassignment: 'Reassigned',
  status_update: 'Status changed',
  participants_updated: 'Contributors updated',
  inquiry: 'Inquiry sent',
  implementation_docs_updated: 'Documentation updated',
  comment: 'Comment',
  time_logged: 'Time logged',
  flag: 'Flag',
  attachment: 'Attachment',
  communication: 'Message',
  promoted_to_project: 'Promoted',
  'request.created': 'Received',
  'request.assigned': 'Assigned',
  'request.reassigned': 'Reassigned',
};

function person(value) {
  const text = displayText(value);
  if (!text) return '';
  const label = assigneeLabel(text);
  return label === 'Unassigned' ? text : label;
}

function describeActivity(item) {
  if (!item || typeof item !== 'object') return 'Activity';
  const type = typeof item.type === 'string' ? item.type : '';
  const note = displayText(item.notes || item.assignee_notes);
  if (type === 'created' || type === 'request.created') {
    return note || 'Request entered the queue.';
  }
  if (type === 'reassignment') {
    const who = person(item.assigned_to) || '—';
    const from = person(item.previous_assignee) || '—';
    return note ? `Reassigned from ${from} to ${who}. ${note}` : `Reassigned from ${from} to ${who}.`;
  }
  if (type === 'assignment' || type === 'request.assigned' || type === 'request.reassigned') {
    const who = person(item.assigned_to) || '—';
    return note ? `Assigned to ${who}. ${note}` : `Assigned to ${who}.`;
  }
  if (type === 'participants_updated') {
    const list = Array.isArray(item.participants)
      ? item.participants.map((email) => person(email)).filter(Boolean)
      : [];
    return list.length
      ? `Contributors set to ${list.join(', ')}.`
      : 'Contributors cleared.';
  }
  if (type === 'status_update') {
    const from = statusToDisplay(displayText(item.fromStatus) || item.fromStatus);
    const to = statusToDisplay(displayText(item.toStatus) || item.toStatus);
    const daysText = displayText(item.estimated_closure_days);
    const days = daysText ? ` · ${daysText} days` : '';
    const fromPriority = displayText(item.fromPriority);
    const toPriority = displayText(item.toPriority);
    const priority = fromPriority && toPriority && fromPriority !== toPriority
      ? ` · priority ${fromPriority} → ${toPriority}`
      : '';
    return `${from} → ${to}${days}${priority}`;
  }
  if (type === 'inquiry') {
    const subject = displayText(item.subject);
    return subject ? `Inquiry: ${subject}` : 'Inquiry sent to the requestor.';
  }
  if (type === 'communication') {
    const subject = displayText(item.subject);
    const status = displayText(item.status);
    const kind = displayText(item.kind) || 'Message';
    return `${kind}${subject ? `: ${subject}` : ''}${status ? ` · ${status}` : ''}`;
  }
  if (type === 'comment') {
    return note || 'Internal comment added.';
  }
  if (type === 'time_logged') {
    const hours = displayText(item.hours);
    const label = hours ? `${hours}h` : 'Time';
    return note ? `${label} logged. ${note}` : `${label} logged.`;
  }
  if (type === 'flag') {
    const flags = [
      item.needsClarification ? 'Needs clarification' : '',
      item.needsRework ? 'Needs rework' : '',
    ].filter(Boolean);
    const label = flags.length ? flags.join(' · ') : 'Flags cleared';
    return note ? `${label}. ${note}` : label;
  }
  if (type === 'attachment') {
    const name = displayText(item.fileName) || 'File';
    return note ? `${note}: ${name}` : name;
  }
  if (type === 'implementation_docs_updated') {
    return 'Implementation documentation saved.';
  }
  if (type === 'promoted_to_project') {
    const projectName = displayText(item.projectName);
    return projectName ? `Opened project ${projectName}.` : 'Opened as a project.';
  }
  return note || displayText(type) || 'Activity';
}

export default function ActivityTimeline({ items = [], loading, error, hasMore, onLoadMore }) {
  if (loading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="rounded-xl border border-slate-100 bg-slate-50 h-20 animate-pulse" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <p className="text-sm text-red-700 py-4 px-4 rounded-xl border border-red-100 bg-red-50 leading-relaxed">
        {displayText(error) || 'Activity could not be loaded.'}
      </p>
    );
  }

  const rows = Array.isArray(items) ? items : [];

  if (!rows.length) {
    return (
      <p className="text-sm text-slate-500 py-6 px-4 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50 leading-relaxed">
        No activity yet. Assign the request, update its status, or add a comment to start the trail.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <ol className="space-y-3">
        {rows.map((item, idx) => {
          if (!item || typeof item !== 'object') {
            return (
              <li key={`activity-${idx}`} className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                <p className="text-sm text-slate-500">This update could not be shown.</p>
              </li>
            );
          }
          const label = TYPE_LABELS[item.type] || 'Update';
          const actor = person(item.user || item.assigned_by) || 'System';
          const when = item.timestamp || item.createdAt;
          return (
            <li key={displayText(item.id) || `activity-${idx}`} className="rounded-xl border border-slate-100 bg-slate-50 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{label}</p>
              <p className="mt-1 text-[15px] font-medium text-slate-800 leading-relaxed whitespace-pre-wrap break-words">
                {displayText(describeActivity(item)) || 'Activity'}
              </p>
              {item.type === 'status_update' && displayText(item.observation) && (
                <p className="mt-2 text-[15px] text-slate-700 leading-relaxed whitespace-pre-wrap break-words rounded-lg bg-white border border-slate-100 p-3">
                  {displayText(item.observation)}
                </p>
              )}
              {item.type === 'communication' && displayText(item.notes) && (
                <p className="mt-2 text-sm text-red-700 leading-relaxed break-words">{displayText(item.notes)}</p>
              )}
              <p className="mt-2 text-xs text-slate-500 break-words">
                {actor}
                {when ? ` · ${formatTimestamp(when)}` : ''}
              </p>
            </li>
          );
        })}
      </ol>
      {hasMore && (
        <button type="button" className="btn-secondary w-full" onClick={onLoadMore}>
          Load older activity
        </button>
      )}
    </div>
  );
}

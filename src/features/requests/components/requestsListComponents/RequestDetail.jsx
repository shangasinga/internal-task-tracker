import ModalShell from '../../../../components/shared/ModalShell';
import ModalFooter from '../../../../components/shared/ModalFooter';
import StatusBadge from '../../../../components/shared/StatusBadge';
import {
  getRequestStatus,
  getRequestPriority,
  getRequestDueDate,
} from '../../../../utils/requestUtils';
import { parseRequestDate, isOverdue } from '../../../../utils/dateUtils';

/**
 * Enterprise-style task detail panel — real Firestore fields only.
 */
export default function RequestDetail({
  onClose,
  row,
  onAssign,
  onUpdateStatus,
  onConvert,
  canConvert,
}) {
  if (!row) return null;

  const title =
    row.title ||
    row.improvement_description ||
    `Task ${row.row_id || row.id?.slice(0, 8)}`;
  const status = getRequestStatus(row);
  const priority = getRequestPriority(row);
  const due = getRequestDueDate(row);
  const created =
    parseRequestDate(row.createdAt) ||
    parseRequestDate(row.created_at) ||
    parseRequestDate(row.timestamp);
  const overdue = due && isOverdue(due) && status !== 'Done';
  const linked = row.projectId || row.linkedProjectId;

  return (
    <ModalShell
      isOpen
      onClose={onClose}
      title={title}
      subtitle={`${row.row_id || row.id?.slice(0, 8) || 'Task'} · ${row.type || row.improvement_type || 'Intake'}`}
      size="lg"
      footer={
        <ModalFooter onCancel={onClose} cancelLabel="Close">
          {onAssign && (
            <button type="button" className="btn-secondary" onClick={onAssign}>
              Assign
            </button>
          )}
          {onUpdateStatus && (
            <button type="button" className="btn-secondary" onClick={onUpdateStatus}>
              Update status
            </button>
          )}
          {canConvert && onConvert && !linked && (
            <button type="button" className="btn-primary" onClick={onConvert}>
              Convert to project
            </button>
          )}
        </ModalFooter>
      }
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={status} />
          <span className="badge-priority capitalize">{priority}</span>
          {overdue && (
            <span className="badge bg-red-50 text-red-700 ring-1 ring-red-200">Overdue</span>
          )}
          {linked && (
            <span className="badge bg-amber-50 text-amber-800 ring-1 ring-amber-200">
              Linked to project
            </span>
          )}
          {row.suggestConversion && (
            <span className="badge bg-sky-50 text-sky-800 ring-1 ring-sky-200">
              Conversion suggested
            </span>
          )}
        </div>

        <section>
          <h3 className="section-label !mb-2">Description</h3>
          <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
            {row.description || row.improvement_description || '—'}
          </p>
        </section>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <DetailField label="Type" value={row.type || row.improvement_type} />
          <DetailField
            label="Systems"
            value={
              Array.isArray(row.systemsInvolved)
                ? row.systemsInvolved.join(', ')
                : row.systems_involved
            }
          />
          <DetailField label="Department" value={row.department || row.departments} />
          <DetailField
            label="Markets / countries"
            value={
              Array.isArray(row.countries)
                ? row.countries.join(', ')
                : row.benefiting_market
            }
          />
          <DetailField label="Requested by" value={row.requestedBy || row.requestor} />
          <DetailField label="Assigned to" value={row.assignedTo || row.assigned_to || 'Unassigned'} />
          <DetailField
            label="Created"
            value={created ? created.toLocaleDateString() : row.timestamp || '—'}
          />
          <DetailField
            label="Due"
            value={due ? String(due).slice(0, 10) : '—'}
          />
          {row.estimatedHours != null && Number(row.estimatedHours) > 0 && (
            <DetailField label="Estimated hours" value={row.estimatedHours} />
          )}
          {row.actualHours != null && Number(row.actualHours) > 0 && (
            <DetailField label="Actual hours" value={row.actualHours} />
          )}
        </div>

        {row.conversionCriteriaMet?.length > 0 && (
          <p className="text-xs text-amber-800 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2">
            Conversion criteria met: {row.conversionCriteriaMet.join(', ')}
          </p>
        )}
      </div>
    </ModalShell>
  );
}

function DetailField({ label, value }) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{label}</p>
      <p className="mt-0.5 text-sm font-medium text-slate-800">{value || '—'}</p>
    </div>
  );
}

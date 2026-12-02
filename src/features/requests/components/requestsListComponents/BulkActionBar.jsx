import { useEffect, useState } from 'react';
import { ArrowPathIcon, TagIcon, UserPlusIcon, XMarkIcon } from '@heroicons/react/24/outline';
import ModalShell from '../../../../components/shared/ModalShell';
import ModalFooter from '../../../../components/shared/ModalFooter';
import ModalAlert from '../../../../components/shared/ModalAlert';
import { useActiveUsers, usersToSelectOptions } from '../../../../hooks/useActiveUsers';
import { fetchRequestCategories } from '../../../../lib/requestCategories';
import {
  BULK_STATUSES,
  bulkAssign,
  bulkCategory,
  bulkStatus,
  bulkStatusNeedsReason,
  bulkSummary,
} from '../../../../lib/bulkRequests';

const MODES = {
  assign: { title: 'Assign selected requests', icon: UserPlusIcon, submit: 'Assign' },
  status: { title: 'Change status of selected requests', icon: ArrowPathIcon, submit: 'Update status' },
  category: { title: 'Set category of selected requests', icon: TagIcon, submit: 'Set category' },
};

/** Bottom bar for acting on several requests at once. Each request is updated the same way the side panel does it. */
export default function BulkActionBar({ rows, actor, onDone, onClear }) {
  const [mode, setMode] = useState(null);
  const [assignee, setAssignee] = useState('');
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState('wip');
  const [days, setDays] = useState('');
  const [reason, setReason] = useState('');
  const [categoryTag, setCategoryTag] = useState('');
  const [categories, setCategories] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const { data: users = [] } = useActiveUsers();

  useEffect(() => {
    if (mode !== 'category') return;
    fetchRequestCategories()
      .then((items) => setCategories(items.filter((item) => item?.tag && item.tag !== 'other')))
      .catch(() => setCategories([]));
  }, [mode]);

  if (!rows.length) return null;
  const count = rows.length;
  const plural = count === 1 ? 'request' : 'requests';
  const needsReason = bulkStatusNeedsReason(rows, status);

  const open = (next) => {
    setError('');
    setMode(next);
  };
  const close = () => !saving && setMode(null);

  const submit = async () => {
    setError('');
    let run;
    if (mode === 'assign') {
      if (!assignee) return setError('Choose who should own these requests.');
      run = () => bulkAssign(rows, { assignedTo: assignee, notes, actor });
    } else if (mode === 'status') {
      const n = Number.parseInt(days, 10);
      if (!Number.isInteger(n) || n < 1 || n > 90) return setError('Estimated completion days must be between 1 and 90.');
      if (needsReason && !reason.trim()) return setError('Add a reason. It is required when pausing or reopening requests.');
      run = () => bulkStatus(rows, { status, days: n, reason, actor });
    } else {
      const chosen = categories.find((item) => item.tag === categoryTag);
      run = () => bulkCategory(rows, { categoryTag, categoryName: chosen?.name || '', actor });
    }
    setSaving(true);
    try {
      const result = await run();
      setMode(null);
      setNotes('');
      setReason('');
      onDone(bulkSummary(result), result);
    } catch (err) {
      setError(err?.message || 'The update could not finish.');
    } finally {
      setSaving(false);
    }
  };

  const config = mode ? MODES[mode] : null;

  return (
    <>
      <div className="fixed inset-x-0 bottom-20 z-40 flex justify-center px-4 lg:bottom-6">
        <div
          role="toolbar"
          aria-label="Bulk actions"
          className="flex flex-wrap items-center gap-2 rounded-2xl bg-slate-900 px-3 py-2 text-sm text-white shadow-2xl"
        >
          <span className="px-2 font-semibold">{count} selected</span>
          <span className="h-5 w-px bg-white/15" aria-hidden="true" />
          <button type="button" onClick={() => open('assign')} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium hover:bg-white/10">
            <UserPlusIcon className="h-4 w-4" /> Assign
          </button>
          <button type="button" onClick={() => open('status')} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium hover:bg-white/10">
            <ArrowPathIcon className="h-4 w-4" /> Status
          </button>
          <button type="button" onClick={() => open('category')} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium hover:bg-white/10">
            <TagIcon className="h-4 w-4" /> Category
          </button>
          <button type="button" onClick={onClear} aria-label="Clear selection" className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white">
            <XMarkIcon className="h-4 w-4" />
          </button>
        </div>
      </div>

      <ModalShell
        isOpen={Boolean(config)}
        onClose={close}
        icon={config?.icon}
        title={config?.title}
        subtitle={`${count} ${plural} selected. Requests that already match are left as they are.`}
        size="sm"
        footer={<ModalFooter onCancel={close} onSubmit={submit} submitLabel={config?.submit} loading={saving} />}
      >
        <ModalAlert message={error} />
        {mode === 'assign' && (
          <div className="space-y-4">
            <label className="block">
              <span className="form-label">Owner</span>
              <select className="form-input" value={assignee} onChange={(e) => setAssignee(e.target.value)}>
                <option value="">Choose a teammate</option>
                {usersToSelectOptions(users).map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="form-label">Note for the owner (optional)</span>
              <textarea className="form-input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </label>
            <p className="text-xs text-slate-500">The new owner is notified for each request, as with a single assignment.</p>
          </div>
        )}
        {mode === 'status' && (
          <div className="space-y-4">
            <label className="block">
              <span className="form-label">New status</span>
              <select className="form-input" value={status} onChange={(e) => setStatus(e.target.value)}>
                {BULK_STATUSES.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="form-label">Estimated completion days (1–90)</span>
              <input type="number" min={1} max={90} className="form-input" value={days} onChange={(e) => setDays(e.target.value)} />
            </label>
            <label className="block">
              <span className="form-label">{needsReason ? 'Reason (required)' : 'Observation (optional)'}</span>
              <textarea className="form-input" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
            </label>
            <p className="text-xs text-slate-500">
              Each requester gets the usual status update email. To mark requests Solved, use the side panel so the
              documentation is recorded.
            </p>
          </div>
        )}
        {mode === 'category' && (
          <label className="block">
            <span className="form-label">Category</span>
            <select className="form-input" value={categoryTag} onChange={(e) => setCategoryTag(e.target.value)}>
              <option value="">No category (counts as Other)</option>
              {categories.map((item) => (
                <option key={item.tag} value={item.tag}>{item.name || item.tag}</option>
              ))}
            </select>
          </label>
        )}
      </ModalShell>
    </>
  );
}

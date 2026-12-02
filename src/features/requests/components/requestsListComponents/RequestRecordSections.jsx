import { useEffect, useState } from 'react';
import { formatTimestamp } from '../../../../utils/statusHelpers';
import { assigneeLabel } from '../../../../utils/requestUtils';
import { displayText } from '../../../../utils/displayText';
import {
  addRequestComment,
  addRequestTimeLog,
  listRequestAttachments,
  listRequestComments,
  listRequestCommunications,
  listRequestTimeLogs,
  removeRequestAttachment,
  saveRequestAttachment,
} from '../../../../lib/requestCollaboration';
import { deleteAttachmentFile, uploadAttachmentFile } from '../../../../lib/requestAttachments';
import ButtonSpinner from '../../../../components/shared/ButtonSpinner';

function person(email) {
  const label = assigneeLabel(displayText(email));
  if (!displayText(email)) return 'Someone';
  return label === 'Unassigned' ? displayText(email) : label;
}

function when(value) {
  return value ? formatTimestamp(value) : '';
}

export function RequestNotesSection({ row, canEdit, currentUser, onChanged }) {
  const [items, setItems] = useState([]);
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      setItems(await listRequestComments(row));
    } catch (err) {
      setError(err.message || 'Comments could not be loaded.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (row?.id) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row?.id]);

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      await addRequestComment({ row, body, currentUserEmail: currentUser?.email });
      setBody('');
      await load();
      onChanged?.();
    } catch (err) {
      setError(err.message || 'The comment could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="space-y-3">
      <div>
        <h3 className="text-sm font-semibold text-slate-800">Internal comments</h3>
        <p className="text-sm text-slate-500 mt-0.5 leading-relaxed">
          Visible to the team. These notes stay off requester emails.
        </p>
      </div>
      {error && <p className="text-sm text-red-700 leading-relaxed">{error}</p>}
      {loading ? (
        <p className="text-sm text-slate-500">Loading comments…</p>
      ) : !Array.isArray(items) || items.length === 0 ? (
        <p className="text-sm text-slate-500 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-4">
          No comments yet.
        </p>
      ) : (
        <ul className="space-y-2">
          {items.map((item, index) => (
            <li key={displayText(item?.id) || `comment-${index}`} className="rounded-xl border border-slate-100 bg-slate-50 p-4">
              <p className="text-[15px] text-slate-800 leading-relaxed whitespace-pre-wrap break-words">{displayText(item?.body)}</p>
              <p className="mt-2 text-xs text-slate-500 break-words">
                {person(item?.authorEmail)}
                {item?.createdAt ? ` · ${when(item.createdAt)}` : ''}
              </p>
            </li>
          ))}
        </ul>
      )}
      {canEdit && (
        <div className="space-y-2">
          <textarea
            rows={5}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="form-input resize-y min-h-[8rem]"
            placeholder="Add a note for the team…"
            disabled={saving}
          />
          <button type="button" className="btn-secondary w-full" onClick={save} disabled={saving || !body.trim()}>
            {saving && <ButtonSpinner />}
            {saving ? 'Saving…' : 'Add comment'}
          </button>
        </div>
      )}
    </section>
  );
}

export function RequestTimeSection({ row, canEdit, currentUser, onChanged }) {
  const [items, setItems] = useState([]);
  const [hours, setHours] = useState('');
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      setItems(await listRequestTimeLogs(row));
    } catch (err) {
      setError(err.message || 'Time logs could not be loaded.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (row?.id) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row?.id]);

  const total = (Array.isArray(items) ? items : []).reduce((sum, item) => sum + (Number(item?.hours) || 0), 0);

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      await addRequestTimeLog({ row, hours, note, currentUserEmail: currentUser?.email });
      setHours('');
      setNote('');
      await load();
      onChanged?.();
    } catch (err) {
      setError(err.message || 'Time could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="space-y-3 pt-5 border-t border-slate-100">
      <div>
        <h3 className="text-sm font-semibold text-slate-800">Time on this request</h3>
        <p className="text-sm text-slate-500 mt-0.5 leading-relaxed">
          {loading ? 'Loading…' : `${total.toFixed(2)} hours logged`}
        </p>
      </div>
      {error && <p className="text-sm text-red-700 leading-relaxed">{error}</p>}
      {!loading && (!Array.isArray(items) || items.length === 0) && (
        <p className="text-sm text-slate-500">No time logged yet.</p>
      )}
      <ul className="space-y-2">
        {(Array.isArray(items) ? items : []).map((item, index) => (
          <li key={displayText(item?.id) || `time-${index}`} className="rounded-xl border border-slate-100 bg-white px-4 py-3">
            <p className="text-[15px] font-medium text-slate-800">{displayText(item?.hours) || '0'}h</p>
            {displayText(item?.note) && (
              <p className="text-sm text-slate-700 mt-1 whitespace-pre-wrap break-words leading-relaxed">{displayText(item?.note)}</p>
            )}
            <p className="mt-1 text-xs text-slate-500 break-words">
              {person(item?.userEmail)}
              {item?.loggedAt ? ` · ${when(item.loggedAt)}` : ''}
            </p>
          </li>
        ))}
      </ul>
      {canEdit && (
        <div className="grid grid-cols-1 sm:grid-cols-[8rem_1fr] gap-2">
          <input
            type="number"
            min="0.25"
            max="24"
            step="0.25"
            value={hours}
            onChange={(e) => setHours(e.target.value)}
            className="form-input"
            placeholder="Hours"
            disabled={saving}
          />
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="form-input"
            placeholder="What the time was for (optional)"
            disabled={saving}
          />
          <button type="button" className="btn-secondary sm:col-span-2" onClick={save} disabled={saving}>
            {saving && <ButtonSpinner />}
            {saving ? 'Saving…' : 'Log time'}
          </button>
        </div>
      )}
    </section>
  );
}

export function RequestAttachmentsSection({ row, canEdit, currentUser, onChanged }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      setItems(await listRequestAttachments(row));
    } catch (err) {
      setError(err.message || 'Attachments could not be loaded.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (row?.id) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row?.id]);

  const onFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setSaving(true);
    setError('');
    try {
      const token = await currentUser.getIdToken();
      const uploaded = await uploadAttachmentFile(file, token);
      await saveRequestAttachment({ row, file: uploaded, currentUserEmail: currentUser?.email });
      await load();
      onChanged?.();
    } catch (err) {
      setError(err.message || 'The file could not be uploaded.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (item) => {
    setSaving(true);
    setError('');
    try {
      const token = await currentUser.getIdToken();
      await deleteAttachmentFile(item, token);
      await removeRequestAttachment({ row, attachment: item, currentUserEmail: currentUser?.email });
      await load();
      onChanged?.();
    } catch (err) {
      setError(err.message || 'The file could not be removed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="space-y-3">
      <div>
        <h3 className="text-sm font-semibold text-slate-800">Attachments</h3>
        <p className="text-sm text-slate-500 mt-0.5 leading-relaxed">
          PDF, text, CSV, Word, Excel, or an image. 5 MB each. A Google Doc link in the documentation is preferred.
        </p>
      </div>
      {error && <p className="text-sm text-red-700 leading-relaxed">{error}</p>}
      {loading ? (
        <p className="text-sm text-slate-500">Loading files…</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-slate-500">No files attached.</p>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <li key={item.id} className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3">
              <div className="min-w-0">
                <a href={displayText(item.url) || '#'} target="_blank" rel="noreferrer" className="text-[15px] font-medium text-amber-800 break-words hover:underline">
                  {displayText(item.fileName) || 'File'}
                </a>
                <p className="text-xs text-slate-500 mt-1 break-words">
                  {person(item.uploadedBy)}
                  {item.uploadedAt ? ` · ${when(item.uploadedAt)}` : ''}
                </p>
              </div>
              {canEdit && (
                <button type="button" className="text-xs font-semibold text-red-600 shrink-0" onClick={() => remove(item)} disabled={saving}>
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {canEdit && (
        <label className={`btn-secondary w-full ${saving ? 'pointer-events-none opacity-60' : 'cursor-pointer'}`} aria-busy={saving}>
          {saving && <ButtonSpinner />}
          {saving ? 'Working…' : 'Upload a file'}
          <input type="file" className="sr-only" onChange={onFile} disabled={saving} />
        </label>
      )}
    </section>
  );
}

export function RequestMessageHistory({ row, reloadKey }) {
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!row?.id) return;
    let mounted = true;
    listRequestCommunications(row)
      .then((rows) => {
        if (mounted) setItems(rows);
      })
      .catch((err) => {
        if (mounted) setError(err.message || 'Messages could not be loaded.');
      });
    return () => {
      mounted = false;
    };
  }, [row, reloadKey]);

  if (error) return <p className="text-sm text-red-700 leading-relaxed">{displayText(error) || 'Messages could not be loaded.'}</p>;
  const rows = Array.isArray(items) ? items : [];
  if (!rows.length) {
    return (
      <p className="text-sm text-slate-500 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-4 leading-relaxed">
        No follow-ups recorded on this ticket yet.
      </p>
    );
  }

  return (
    <ul className="space-y-2">
      {rows.map((item, index) => (
        <li key={displayText(item?.id) || `message-${index}`} className="rounded-xl border border-slate-100 bg-slate-50 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {displayText(item?.status) || 'queued'}
          </p>
          <p className="mt-1 text-[15px] font-medium text-slate-800 break-words">{displayText(item?.subject) || 'Follow-up'}</p>
          {displayText(item?.textBody) && (
            <p className="mt-2 text-sm text-slate-700 whitespace-pre-wrap break-words leading-relaxed max-h-40 overflow-y-auto">
              {displayText(item?.textBody)}
            </p>
          )}
          {displayText(item?.errorMessage) && (
            <p className="mt-2 text-sm text-red-700 break-words">{displayText(item?.errorMessage)}</p>
          )}
          <p className="mt-2 text-xs text-slate-500 break-words">
            {person(item?.createdBy)}
            {item?.createdAt ? ` · ${when(item.createdAt)}` : ''}
          </p>
        </li>
      ))}
    </ul>
  );
}

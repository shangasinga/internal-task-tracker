import { useEffect, useMemo, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { useQueryClient } from '@tanstack/react-query';
import { PlusIcon, TagIcon, TrashIcon } from '@heroicons/react/24/outline';
import { db } from '../../../../firebaseConfig';
import { useAuth } from '../../../hooks/AuthContext';
import {
  addRequestCategory,
  fetchRequestCategories,
  removeRequestCategory,
} from '../../../lib/requestCategories';
import { categoryTagFromName, UNCATEGORIZED_LABEL, UNCATEGORIZED_TAG } from '../../../lib/categoryTag';
import ModalShell from '../../../components/shared/ModalShell';
import ModalFooter from '../../../components/shared/ModalFooter';
import ButtonSpinner from '../../../components/shared/ButtonSpinner';

function TagChip({ tag, muted = false }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] ${
        muted ? 'border-slate-200 bg-slate-50 text-slate-500' : 'border-amber-200 bg-amber-50 text-amber-800'
      }`}
    >
      <TagIcon className="h-3 w-3" aria-hidden="true" />
      {tag}
    </span>
  );
}

function addedOn(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(undefined, { dateStyle: 'medium' });
}

export default function RequestCategoriesPanel() {
  const { currentUser } = useAuth();
  const queryClient = useQueryClient();
  const [items, setItems] = useState([]);
  const [usage, setUsage] = useState({});
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [retireTarget, setRetireTarget] = useState(null);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      fetchRequestCategories(),
      getDoc(doc(db, 'metrics', 'categories')).catch(() => null),
    ])
      .then(([rows, summary]) => {
        if (!mounted) return;
        setItems(rows);
        setUsage(summary?.exists() ? summary.data().byCategory || {} : {});
      })
      .catch((err) => {
        if (mounted) setError(err.message || 'Categories could not be loaded.');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const previewTag = categoryTagFromName(name);
  const sorted = useMemo(
    () => [...items].sort((a, b) => String(a.name).localeCompare(String(b.name))),
    [items]
  );

  const addCategory = async (e) => {
    e?.preventDefault();
    setError('');
    setSaving(true);
    try {
      setItems(await addRequestCategory(name, currentUser?.email));
      queryClient.invalidateQueries({ queryKey: ['requestCategories'] });
      setName('');
    } catch (err) {
      setError(err.message || 'Category could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const retireCategory = async () => {
    if (!retireTarget) return;
    setSaving(true);
    setError('');
    try {
      setItems(await removeRequestCategory(retireTarget.tag, currentUser?.email));
      queryClient.invalidateQueries({ queryKey: ['requestCategories'] });
      setRetireTarget(null);
    } catch (err) {
      setError(err.message || 'Category could not be deleted.');
    } finally {
      setSaving(false);
    }
  };

  const usageCount = (tag) => Number(usage[tag]?.count || 0);

  return (
    <div className="space-y-6">
      <header>
        <h3 className="text-lg font-bold text-slate-900 tracking-tight">Request categories</h3>
        <p className="text-sm text-slate-500 mt-1">
          The tag is created from the name and never changes. Delete a category when it is retired; requests already
          tagged keep their tag. Requests with no category count as {UNCATEGORIZED_LABEL}.
        </p>
      </header>

      <form onSubmit={addCategory} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
        <label htmlFor="categoryName" className="form-label">New category</label>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            id="categoryName"
            type="text"
            className="form-input"
            value={name}
            placeholder="e.g. Finance reporting"
            onChange={(e) => setName(e.target.value)}
          />
          <button type="submit" className="btn-primary gap-2 shrink-0" disabled={saving || !previewTag}>
            {saving ? <ButtonSpinner /> : <PlusIcon className="h-4 w-4" />}
            {saving ? 'Saving…' : 'Add category'}
          </button>
        </div>
        <p className="mt-2 flex items-center gap-2 text-xs text-slate-500">
          Tag
          {previewTag ? <TagChip tag={previewTag} /> : <span className="text-slate-400">appears as you type</span>}
        </p>
        {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
      </form>

      {loading ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-14 rounded-xl bg-slate-100 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200">
          <div className="hidden sm:grid grid-cols-[minmax(0,1fr),110px,110px,48px] gap-4 bg-slate-50 px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            <span>Category and tag</span>
            <span>Added</span>
            <span className="text-right">Requests</span>
            <span className="sr-only">Actions</span>
          </div>
          <ul className="divide-y divide-slate-100">
            <li className="grid grid-cols-[minmax(0,1fr),auto] sm:grid-cols-[minmax(0,1fr),110px,110px,48px] items-center gap-4 px-4 py-3">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="font-medium text-slate-900">{UNCATEGORIZED_LABEL}</span>
                <TagChip tag={UNCATEGORIZED_TAG} muted />
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Reserved</span>
              </div>
              <span className="hidden sm:block text-xs text-slate-400">Built in</span>
              <span className="text-right text-sm font-semibold tabular-nums text-slate-700">
                {usageCount(UNCATEGORIZED_TAG)}
              </span>
              <span className="hidden sm:block" />
            </li>
            {sorted.map((item) => (
              <li
                key={item.tag}
                className="grid grid-cols-[minmax(0,1fr),auto,auto] sm:grid-cols-[minmax(0,1fr),110px,110px,48px] items-center gap-4 px-4 py-3"
              >
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="font-medium text-slate-900 truncate">{item.name}</span>
                  <TagChip tag={item.tag} />
                </div>
                <span className="hidden sm:block text-xs text-slate-500">{addedOn(item.createdAt) || '—'}</span>
                <span className="text-right text-sm font-semibold tabular-nums text-slate-700">{usageCount(item.tag)}</span>
                <button
                  type="button"
                  className="justify-self-end rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                  onClick={() => setRetireTarget(item)}
                  disabled={saving}
                  aria-label={`Delete ${item.name}`}
                  title="Delete retired category"
                >
                  <TrashIcon className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
          {sorted.length === 0 && (
            <p className="border-t border-slate-100 px-4 py-6 text-center text-sm text-slate-500">
              No categories yet. Add the first one above.
            </p>
          )}
        </div>
      )}
      <p className="text-xs text-slate-400">Request counts come from the daily summary.</p>

      <ModalShell
        isOpen={!!retireTarget}
        onClose={() => !saving && setRetireTarget(null)}
        title="Delete retired category"
        subtitle={retireTarget?.name}
        size="sm"
        footer={
          <ModalFooter
            onCancel={() => setRetireTarget(null)}
            onSubmit={retireCategory}
            submitLabel={saving ? 'Deleting…' : 'Delete category'}
            variant="danger"
            loading={saving}
          />
        }
      >
        <p className="text-sm text-slate-600">
          It will no longer be offered when categorising requests.
          {retireTarget && usageCount(retireTarget.tag) > 0
            ? ` The ${usageCount(retireTarget.tag)} request${usageCount(retireTarget.tag) === 1 ? '' : 's'} already tagged keep the tag and still count under it.`
            : ''}
        </p>
        {retireTarget && (
          <p className="mt-3 flex items-center gap-2 text-xs text-slate-500">
            Tag <TagChip tag={retireTarget.tag} />
          </p>
        )}
      </ModalShell>
    </div>
  );
}

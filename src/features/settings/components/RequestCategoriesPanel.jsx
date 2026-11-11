import { useEffect, useState } from 'react';
import { useAuth } from '../../../hooks/AuthContext';
import { addRequestCategory, fetchRequestCategories } from '../../../lib/requestCategories';
import { UNCATEGORIZED_LABEL } from '../../../lib/categoryTag';

export default function RequestCategoriesPanel() {
  const { currentUser } = useAuth();
  const [items, setItems] = useState([]);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let mounted = true;
    fetchRequestCategories()
      .then((rows) => {
        if (mounted) setItems(rows);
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

  const addCategory = async () => {
    setError('');
    setSaving(true);
    try {
      const next = await addRequestCategory(name, currentUser?.email);
      setItems(next);
      setName('');
    } catch (err) {
      setError(err.message || 'Category could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <h3 className="text-lg font-bold text-slate-900 tracking-tight">Request categories</h3>
      <p className="text-sm text-slate-500 -mt-2">
        Each name gets one tag. Requests with no category stay labelled {UNCATEGORIZED_LABEL} and still count on the admin summary.
      </p>
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          className="form-input"
          value={name}
          placeholder="Category name"
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') addCategory();
          }}
        />
        <button type="button" className="btn-primary shrink-0" onClick={addCategory} disabled={saving}>
          {saving ? 'Saving…' : 'Add category'}
        </button>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {loading ? (
        <p className="text-sm text-slate-500">Loading categories…</p>
      ) : (
        <ul className="divide-y divide-slate-100 border border-slate-100 rounded-xl">
          <li className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
            <span className="font-medium text-slate-800">{UNCATEGORIZED_LABEL}</span>
            <span className="text-xs text-slate-400">Reserved</span>
          </li>
          {items.map((item) => (
            <li key={item.tag} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <span className="font-medium text-slate-800">{item.name}</span>
              <span className="text-xs text-slate-400">{item.tag}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

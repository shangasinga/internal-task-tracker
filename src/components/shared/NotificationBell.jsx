import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BellIcon } from '@heroicons/react/24/outline';
import { collection, doc, getDocs, limit, orderBy, query, updateDoc, where } from 'firebase/firestore';
import { db } from '../../../firebaseConfig';
import { formatTimestamp } from '../../utils/statusHelpers';

const MAX_ITEMS = 20;

export default function NotificationBell({ email }) {
  const navigate = useNavigate();
  const rootRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');

  const load = async () => {
    if (!email) return;
    try {
      // Newest 20 only: notifications are never deleted, so reading them all grows forever.
      const snap = await getDocs(
        query(
          collection(db, 'notifications'),
          where('recipientEmail', '==', email.toLowerCase()),
          orderBy('createdAt', 'desc'),
          limit(MAX_ITEMS)
        )
      );
      setItems(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      setError('');
    } catch (err) {
      setError(err.message || 'Alerts could not be loaded.');
    }
  };

  // Load on sign-in and each time the bell opens, not again when it closes.
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [email]);
  useEffect(() => {
    if (open) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    const onClick = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const unread = items.filter((item) => !item.read).length;

  const openItem = async (item) => {
    try {
      if (!item.read) await updateDoc(doc(db, 'notifications', item.id), { read: true });
    } catch {
      /* The list still navigates if the read mark fails. */
    }
    setOpen(false);
    const q = item.ticketNumber || item.requestId;
    navigate(q ? `/tasks?q=${encodeURIComponent(q)}` : '/tasks');
  };

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        className="relative p-2.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
        aria-label="Notifications"
        onClick={() => setOpen((v) => !v)}
      >
        <BellIcon className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute top-1.5 right-1.5 min-w-[1rem] h-4 px-1 rounded-full bg-amber-400 text-slate-950 ring-2 ring-white text-[10px] font-bold leading-4 text-center">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-[min(22rem,calc(100vw-1.5rem))] rounded-xl border border-slate-200 bg-white shadow-xl z-50 p-3">
          <p className="text-sm font-semibold text-slate-900 px-1">Alerts</p>
          {error && <p className="text-sm text-red-700 mt-2 px-1 leading-relaxed">{error}</p>}
          {!error && items.length === 0 && (
            <p className="text-sm text-slate-500 mt-2 px-1 leading-relaxed">
              Assignments, comments, and status changes for you show up here.
            </p>
          )}
          <ul className="mt-2 max-h-80 overflow-y-auto space-y-1">
            {items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className="w-full text-left rounded-lg px-2 py-2 hover:bg-slate-50"
                  onClick={() => openItem(item)}
                >
                  <p className={`text-sm leading-snug break-words ${item.read ? 'text-slate-600' : 'font-semibold text-slate-900'}`}>
                    {item.title}
                  </p>
                  {item.body && (
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed break-words">{item.body}</p>
                  )}
                  {item.createdAt && (
                    <p className="text-[11px] text-slate-400 mt-1">{formatTimestamp(item.createdAt)}</p>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

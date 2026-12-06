export const isOverdue = (dueDate, now = new Date()) => {
  if (!dueDate) return false;
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const due = new Date(dueDate);
  due.setHours(0, 0, 0, 0);
  return due < today;
};

export const getHoursOverdue = (dueDate) => {
  if (!dueDate) return 0;
  const today = new Date();
  const due = new Date(dueDate);
  const diffMs = today - due;
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  return diffHours > 0 ? diffHours : 0;
};

export const parseMDYTimestamp = (value) => {
  if (!value || value === 'null') return new Date(0);

  const [datePart, timePart = '00:00:00'] = value.split(' ');
  const [month, day, year] = datePart.split('/').map(Number);
  const [hour = 0, minute = 0, second = 0] = timePart.split(':').map(Number);

  return new Date(year, month - 1, day, hour, minute, second);
};

/** Parse request dates from Zapier / Google Forms (MDY string, ISO, or Firestore Timestamp) */
export const parseRequestDate = (value) => {
  if (value == null || value === '' || value === 'null') return null;
  if (typeof value?.toDate === 'function') return value.toDate();
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === 'number') {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof value === 'string') {
    if (value.includes('/')) {
      const d = parseMDYTimestamp(value);
      return Number.isNaN(d.getTime()) ? null : d;
    }
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
};

/** This month as 'YYYY-MM' in local time. */
export function currentMonth(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/** 'YYYY-MM' as e.g. "November 2026", 'YYYY' as "2026", or '' otherwise. */
export function monthLabel(month) {
  if (/^\d{4}$/.test(String(month || ''))) return String(month);
  const match = /^(\d{4})-(\d{2})$/.exec(String(month || ''));
  if (!match) return '';
  return new Date(Number(match[1]), Number(match[2]) - 1, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });
}


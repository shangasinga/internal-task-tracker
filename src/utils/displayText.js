/** Turn a Firestore value into text React can render. Objects are not rendered raw. */
export function displayText(value, depth = 0) {
  if (value == null || value === false) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (depth > 4) return '';
  if (value instanceof Date) {
    try {
      return Number.isNaN(value.getTime()) ? '' : value.toLocaleString();
    } catch {
      return '';
    }
  }
  if (typeof value?.toDate === 'function') {
    try {
      const date = value.toDate();
      return date instanceof Date && !Number.isNaN(date.getTime()) ? date.toLocaleString() : '';
    } catch {
      return '';
    }
  }
  if (Array.isArray(value)) {
    return value.map((item) => displayText(item, depth + 1)).filter(Boolean).join(', ');
  }
  if (typeof value === 'object') {
    const nested = value.body ?? value.text ?? value.name ?? value.userEmail ?? value.email ?? value.value;
    if (nested != null && nested !== value) return displayText(nested, depth + 1);
    return '';
  }
  try {
    return String(value);
  } catch {
    return '';
  }
}

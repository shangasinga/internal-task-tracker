/** Requests with no category are counted and shown under this reserved tag. */
export const UNCATEGORIZED_TAG = 'other';
export const UNCATEGORIZED_LABEL = 'Other';

/** Stable tag derived from the category name. The tag does not change later. */
export function categoryTagFromName(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function categoryTagError(name, existing = []) {
  const tag = categoryTagFromName(name);
  if (!tag) return 'Enter a category name.';
  if (tag === UNCATEGORIZED_TAG) {
    return 'Other is reserved for requests that have no category yet.';
  }
  if ((existing || []).some((item) => item.tag === tag)) {
    return 'A category with this tag already exists.';
  }
  return '';
}

import { indexChanged, requestIndexFields } from './requestIndex';
import { hasStatusToken, newStatusToken } from './publicStatus';

/** Derived fields and status token to write on a request, or null when it is already up to date. */
export function requestIndexPatch(data: Record<string, unknown>): Record<string, unknown> | null {
  const next = requestIndexFields(data);
  const patch: Record<string, unknown> = indexChanged(data, next) ? { ...next } : {};
  if (!hasStatusToken(data)) patch.statusToken = newStatusToken();
  return Object.keys(patch).length ? patch : null;
}

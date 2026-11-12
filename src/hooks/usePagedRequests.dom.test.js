// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement as h } from 'react';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const fake = vi.hoisted(() => ({ fetchPage: null, count: null }));

vi.mock('../lib/firestore/requestList', () => ({
  LIST_PAGE_SIZE: 25,
  fetchRequestListPage: (...args) => fake.fetchPage(...args),
  countRequestList: (...args) => fake.count(...args),
}));

const { usePagedRequests } = await import('./usePagedRequests');

const TOTAL = 60;
function pageFrom(start) {
  const end = Math.min(start + 25, TOTAL);
  return {
    items: Array.from({ length: end - start }, (_, i) => ({ id: `r${start + i}` })),
    cursor: { lastIndex: end - 1 },
    hasMore: end < TOTAL,
    source: 'firestore',
  };
}

function setup(filters = { view: 'all' }) {
  fake.fetchPage = vi.fn(async (_filters, cursor) => pageFrom(cursor ? cursor.lastIndex + 1 : 0));
  fake.count = vi.fn(async () => TOTAL);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }) => h(QueryClientProvider, { client }, children);
  return renderHook(({ f }) => usePagedRequests(f), { wrapper, initialProps: { f: filters } });
}

afterEach(cleanup);

describe('usePagedRequests', () => {
  it('pages forward with the previous page cursor and back from the cache', async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.rows).toHaveLength(25));
    expect(result.current.totalPages).toBe(3);
    expect(result.current.hasPrevious).toBe(false);
    expect(fake.fetchPage).toHaveBeenLastCalledWith({ view: 'all' }, null);

    act(() => result.current.next());
    await waitFor(() => expect(result.current.rows[0]?.id).toBe('r25'));
    expect(fake.fetchPage).toHaveBeenLastCalledWith({ view: 'all' }, { lastIndex: 24 });

    act(() => result.current.next());
    await waitFor(() => expect(result.current.rows).toHaveLength(10));
    expect(result.current.hasNext).toBe(false);
    expect(result.current.page).toBe(2);

    const calls = fake.fetchPage.mock.calls.length;
    act(() => result.current.previous());
    act(() => result.current.previous());
    await waitFor(() => expect(result.current.rows[0]?.id).toBe('r0'));
    expect(fake.fetchPage.mock.calls.length).toBe(calls);
  });

  it('returns to page one when the filters change', async () => {
    const { result, rerender } = setup();
    await waitFor(() => expect(result.current.hasNext).toBe(true));
    act(() => result.current.next());
    await waitFor(() => expect(result.current.page).toBe(1));

    rerender({ f: { view: 'others', status: 'Solved' } });
    await waitFor(() => expect(result.current.page).toBe(0));
    await waitFor(() =>
      expect(fake.fetchPage).toHaveBeenLastCalledWith({ view: 'others', status: 'Solved' }, null)
    );
  });
});

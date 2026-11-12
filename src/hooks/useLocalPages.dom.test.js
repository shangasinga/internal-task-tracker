// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { createElement as h } from 'react';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { useLocalPages } from './useLocalPages';
import TablePagination from '../components/shared/TablePagination';

afterEach(cleanup);

const ROWS = Array.from({ length: 60 }, (_, i) => ({ id: i }));

describe('useLocalPages', () => {
  it('shows 25 rows per page and stops at the ends', () => {
    const { result } = renderHook(() => useLocalPages(ROWS));
    expect(result.current.rows).toHaveLength(25);
    expect(result.current.totalPages).toBe(3);
    expect(result.current.hasPrevious).toBe(false);

    act(() => result.current.next());
    act(() => result.current.next());
    expect(result.current.rows.map((r) => r.id)).toEqual(ROWS.slice(50).map((r) => r.id));
    expect(result.current.hasNext).toBe(false);
    act(() => result.current.next());
    expect(result.current.page).toBe(2);
  });

  it('returns to page one when the filters change and clamps when rows shrink', () => {
    const { result, rerender } = renderHook(({ rows, key }) => useLocalPages(rows, key), {
      initialProps: { rows: ROWS, key: 'a' },
    });
    act(() => result.current.next());
    rerender({ rows: ROWS, key: 'b' });
    expect(result.current.page).toBe(0);

    act(() => result.current.next());
    act(() => result.current.next());
    rerender({ rows: ROWS.slice(0, 30), key: 'b' });
    expect(result.current.page).toBe(1);
    expect(result.current.rows).toHaveLength(5);
  });
});

describe('TablePagination', () => {
  function Harness() {
    const pager = useLocalPages(ROWS);
    return h(TablePagination, { pager, noun: 'members' });
  }

  it('moves between pages with Previous and Next', () => {
    render(h(Harness));
    expect(screen.getByText('Showing 1–25 of 60')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Previous' }).disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Page 2 of 3')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Showing 51–60 of 60')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Next' }).disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
    expect(screen.getByText('Page 2 of 3')).toBeTruthy();
  });
});

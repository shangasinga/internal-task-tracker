// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement as h } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import CreatedDateControls from './CreatedDateControls';

function renderControls(props = {}) {
  const onMonthChange = vi.fn();
  const onSortChange = vi.fn();
  render(h(CreatedDateControls, { month: '', sort: 'desc', onMonthChange, onSortChange, ...props }));
  return { onMonthChange, onSortChange };
}

describe('CreatedDateControls', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 1, 10));
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('filters by a whole year, then narrows to a month', () => {
    const { onMonthChange } = renderControls();
    fireEvent.change(screen.getByLabelText('Year created'), { target: { value: '2025' } });
    expect(onMonthChange).toHaveBeenLastCalledWith('2025');

    cleanup();
    const next = renderControls({ month: '2025' });
    fireEvent.change(screen.getByLabelText('Month created'), { target: { value: '03' } });
    expect(next.onMonthChange).toHaveBeenLastCalledWith('2025-03');
  });

  it('uses this year when a month is picked first, and keeps the month when the year changes', () => {
    const { onMonthChange } = renderControls();
    fireEvent.change(screen.getByLabelText('Month created'), { target: { value: '11' } });
    expect(onMonthChange).toHaveBeenLastCalledWith('2026-11');

    cleanup();
    const next = renderControls({ month: '2026-11' });
    fireEvent.change(screen.getByLabelText('Year created'), { target: { value: '2024' } });
    expect(next.onMonthChange).toHaveBeenLastCalledWith('2024-11');
  });

  it('does not offer months that have not happened yet', () => {
    vi.setSystemTime(new Date(2026, 4, 10));
    renderControls({ month: '2026' });
    const options = [...screen.getByLabelText('Month created').options];
    expect(options.find((o) => o.value === '05').disabled).toBe(false);
    expect(options.find((o) => o.value === '06').disabled).toBe(true);
  });

  it('clears the date and switches the sort order', () => {
    const { onMonthChange, onSortChange } = renderControls({ month: '2026-11' });
    fireEvent.click(screen.getByLabelText('Clear date created'));
    expect(onMonthChange).toHaveBeenLastCalledWith('');

    expect(screen.getByRole('button', { name: /Newest/ }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: /Oldest/ }));
    expect(onSortChange).toHaveBeenLastCalledWith('asc');
  });
});

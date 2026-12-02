// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement as h } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import StatusFilterCards from './StatusFilterCards';

const counts = { total: 10, scoping: 4, wip: 3, on_hold: 1, deferred: 0, solved: 2 };

describe('StatusFilterCards', () => {
  afterEach(cleanup);

  it('offers Scoping, WIP, On Hold, and Solved with their counts', () => {
    render(h(StatusFilterCards, { counts, selected: 'wip', onSelect: () => {} }));

    expect(screen.getByRole('button', { name: 'Scoping 4' }).getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByRole('button', { name: 'WIP 3' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'On Hold 1' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Solved 2' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Deferred/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^All/ })).toBeNull();
  });

  it('selects a canonical status key, and clicking it again clears the filter', () => {
    const onSelect = vi.fn();
    const view = render(h(StatusFilterCards, { counts, selected: '', onSelect }));
    fireEvent.click(screen.getByRole('button', { name: 'On Hold 1' }));
    expect(onSelect).toHaveBeenCalledWith('on_hold');

    view.rerender(h(StatusFilterCards, { counts, selected: 'on_hold', onSelect }));
    fireEvent.click(screen.getByRole('button', { name: 'On Hold 1' }));
    expect(onSelect).toHaveBeenLastCalledWith('');
  });
});

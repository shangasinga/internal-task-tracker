// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement as h } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const fake = vi.hoisted(() => ({ permissions: {}, docs: {}, reads: [] }));

vi.mock('../../../firebaseConfig', () => ({ db: { type: 'db' }, auth: {}, analytics: null }));
vi.mock('../../hooks/usePermissions', () => ({ usePermissions: () => fake.permissions }));
vi.mock('firebase/firestore', () => ({
  doc: (_db, ...path) => ({ path: path.join('/') }),
  getDoc: async (ref) => {
    fake.reads.push(ref.path);
    const data = fake.docs[ref.path];
    return { exists: () => Boolean(data), data: () => data };
  },
}));

const { default: MarketDepartmentReport } = await import('./MarketDepartmentReport');

const row = (label, total, solved = 0) => ({ label, total, scoping: total - solved, wip: 0, on_hold: 0, deferred: 0, solved, closed: 0 });

function renderReport() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(h(QueryClientProvider, { client }, h(MarketDepartmentReport)));
}

afterEach(() => {
  cleanup();
  fake.reads = [];
});

describe('Markets & departments report', () => {
  it('stays hidden and reads nothing for a viewer', () => {
    fake.permissions = { canMutateRequests: false, loading: false };
    const { container } = renderReport();
    expect(container.textContent).toBe('');
    expect(fake.reads).toEqual([]);
  });

  it('shows markets with status counts, then departments, with search and 25 per page', async () => {
    fake.permissions = { canMutateRequests: true, loading: false };
    fake.docs = {
      'metrics/markets': {
        total: 40,
        multiValue: 3,
        unspecified: 1,
        rows: [row('Kenya', 20, 5), ...Array.from({ length: 29 }, (_, i) => row(`Market ${i + 1}`, 1))],
      },
      'metrics/departments': { total: 40, multiValue: 0, unspecified: 0, rows: [row('Finance', 12, 6)] },
    };
    renderReport();

    const table = await screen.findByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(26);
    const kenya = within(table).getByText('Kenya').closest('tr');
    expect(within(kenya).getAllByRole('cell').map((c) => c.textContent)).toEqual(['Kenya', '20', '15', '0', '0', '0', '5', '25%']);
    expect(screen.getByText(/3 list more than one market/)).toBeTruthy();
    expect(screen.getByText('Page 1 of 2')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Search markets'), { target: { value: 'keny' } });
    await waitFor(() => expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2));

    fireEvent.click(screen.getByRole('button', { name: 'Departments' }));
    await waitFor(() => expect(screen.getByText('Finance')).toBeTruthy());
    expect(fake.reads).toEqual(['metrics/markets', 'metrics/departments']);
  });
});

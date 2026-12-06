// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement as h } from 'react';
import { act, cleanup, fireEvent, render as rtlRender, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/** Render inside a fresh query cache, as the app does. */
function render(ui) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return rtlRender(h(QueryClientProvider, { client }, ui));
}

const store = vi.hoisted(() => ({ docs: {}, writes: [] }));

vi.mock('../../../firebaseConfig', () => ({ db: { type: 'db' }, auth: {}, analytics: null }));

vi.mock('firebase/firestore', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    doc: (_db, ...segments) => ({ path: segments.join('/') }),
    getDoc: async (ref) => {
      const data = store.docs[ref.path];
      return { exists: () => Boolean(data), data: () => data };
    },
    setDoc: async (ref, data, options) => {
      store.writes.push({ path: ref.path, data, options });
      store.docs[ref.path] = options?.merge ? { ...(store.docs[ref.path] || {}), ...data } : data;
    },
    serverTimestamp: () => 'SERVER_TS',
  };
});

vi.mock('../../hooks/AuthContext', () => ({
  useAuth: () => ({ currentUser: { uid: 'u1', email: 'admin@sunking.com', getIdToken: async () => 't' } }),
}));

vi.mock('../../hooks/usePermissions', () => ({
  usePermissions: () => ({ canConfigureSystem: true, canManageUsers: true, isAdmin: true, loading: false }),
}));

vi.mock('../../lib/firestore/api', () => ({
  fetchOrgSettings: async () => store.docs['org/settings'] || null,
}));

const { default: Settings } = await import('./pages/settings');
const { default: RequestCategoriesPanel } = await import('./components/RequestCategoriesPanel');
const { default: CategorySummary } = await import('../dashboard/CategorySummary');

function seed() {
  store.writes = [];
  store.docs = {
    'org/requestCategories': {
      items: [
        { name: 'Finance reporting', tag: 'finance-reporting', createdAt: '2026-11-01T10:00:00Z' },
        { name: 'Logistics', tag: 'logistics', createdAt: '2026-11-02T10:00:00Z' },
      ],
    },
    'org/settings': {
      conversionCriteria: { minSystems: 4, minDepartments: 3, minCountries: 2, minEstimatedHours: 40, autoConvertTypes: ['Full Process Automation'] },
      sessionTimeoutHours: 8,
      sessionTimeoutConfigured: true,
      requirePreEnrollment: true,
    },
    'metrics/categories': {
      total: 9,
      byCategory: {
        other: { name: 'Other', count: 4 },
        'finance-reporting': { name: 'Finance reporting', count: 3 },
        logistics: { name: 'Logistics', count: 2 },
      },
      byStatus: { scoping: 5, wip: 3, solved: 1 },
      byAssignee: { 'amy@sunking.com': 5, unassigned: 4 },
      rows: [
        { categoryTag: 'other', categoryName: 'Other', status: 'scoping', assignee: 'unassigned', count: 4 },
        { categoryTag: 'finance-reporting', categoryName: 'Finance reporting', status: 'wip', assignee: 'amy@sunking.com', count: 3 },
        { categoryTag: 'logistics', categoryName: 'Logistics', status: 'scoping', assignee: 'amy@sunking.com', count: 1 },
        { categoryTag: 'logistics', categoryName: 'Logistics', status: 'solved', assignee: 'amy@sunking.com', count: 1 },
      ],
    },
  };
}

beforeEach(seed);
afterEach(cleanup);

describe('Request categories panel', () => {
  it('shows each tag beside its category name with its request count', async () => {
    render(h(RequestCategoriesPanel));
    const row = (await screen.findByText('Finance reporting')).closest('li');
    expect(within(row).getByText('finance-reporting')).toBeTruthy();
    expect(within(row).getByText('3')).toBeTruthy();
    expect(within(row).queryByRole('textbox')).toBeNull();
  });

  it('previews the tag while typing and adds the category', async () => {
    render(h(RequestCategoriesPanel));
    await screen.findByText('Logistics');
    fireEvent.change(screen.getByLabelText('New category'), { target: { value: "Ops' Planning" } });
    expect(screen.getByText('ops-planning')).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /add category/i }));
    });
    const saved = store.docs['org/requestCategories'].items.map((item) => item.tag);
    expect(saved).toContain('ops-planning');
  });

  it('deletes a retired category after confirmation', async () => {
    render(h(RequestCategoriesPanel));
    await screen.findByText('Logistics');
    fireEvent.click(screen.getByRole('button', { name: 'Delete Logistics' }));
    expect(await screen.findByText(/already tagged keep the tag/)).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Delete category' }));
    });
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Delete Logistics' })).toBeNull());
    expect(store.docs['org/requestCategories'].items.map((item) => item.tag)).toEqual(['finance-reporting']);
  });
});

describe('Settings saves', () => {
  it('saves conversion criteria as plain values and keeps other criteria', async () => {
    render(h(Settings));
    fireEvent.click(screen.getByRole('button', { name: /conversion criteria/i }));
    const input = await screen.findByLabelText('Systems involved');
    await waitFor(() => expect(input.value).toBe('4'));
    fireEvent.change(input, { target: { value: '5' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save criteria' }));
    });

    const write = store.writes.at(-1);
    expect(write.path).toBe('org/settings');
    expect(write.options).toEqual({ merge: true });
    expect(write.data.conversionCriteria).toEqual({ minSystems: 5, minDepartments: 3, minCountries: 2, minEstimatedHours: 40 });
    expect(Object.keys(write.data).sort()).toEqual(['conversionCriteria', 'updatedAt', 'updatedBy']);
    expect(await screen.findByText('Saved')).toBeTruthy();
  });

  it('saves the idle timeout and invite-only choice', async () => {
    render(h(Settings));
    fireEvent.click(screen.getByRole('button', { name: /security/i }));
    const select = await screen.findByLabelText('Idle sign-out');
    await waitFor(() => expect(select.value).toBe('8'));
    fireEvent.change(select, { target: { value: '24' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save security settings' }));
    });
    expect(store.writes.at(-1).data).toMatchObject({
      sessionTimeoutHours: 24,
      sessionTimeoutConfigured: true,
      requirePreEnrollment: true,
    });
  });

  it('no longer offers settings nothing reads', () => {
    render(h(Settings));
    expect(screen.queryByRole('button', { name: /notifications/i })).toBeNull();
    expect(screen.queryByLabelText(/currency/i)).toBeNull();
  });
});

describe('Dashboard category search', () => {
  function renderSummary() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(h(QueryClientProvider, { client }, h(CategorySummary)));
  }

  it('lists grouped results with tags and filters by search text', async () => {
    renderSummary();
    expect(await screen.findByRole('table')).toBeTruthy();
    expect(screen.getAllByRole('row')).toHaveLength(5);

    fireEvent.change(screen.getByLabelText('Search categories'), { target: { value: 'logist' } });
    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(3));
    const table = screen.getByRole('table');
    expect(within(table).getAllByText('logistics')).toHaveLength(2);
    expect(screen.getAllByText(/of/).some((el) => /2\s*of\s*9 requests/.test(el.textContent))).toBe(true);
    expect(screen.getByText('Showing 1–2 of 2')).toBeTruthy();
    expect(screen.getByText('Page 1 of 1')).toBeTruthy();
  });

  it('filters by clicking a category card and clears back to all', async () => {
    renderSummary();
    const card = (await screen.findAllByRole('button', { pressed: false })).find((el) =>
      el.textContent.includes('Finance reporting')
    );
    fireEvent.click(card);
    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(2));
    fireEvent.click(screen.getByRole('button', { name: /clear/i }));
    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(5));
  });

  it('shows an empty state when nothing matches', async () => {
    renderSummary();
    await screen.findByRole('table');
    fireEvent.change(screen.getByLabelText('Search categories'), { target: { value: 'zzz' } });
    expect(await screen.findByText('No requests match this view')).toBeTruthy();
  });
});

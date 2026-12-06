import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  increment,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';

const REQUEST = {
  ticketNumber: 'REQ-2026-000001',
  sourceResponseId: 'form-1',
  schemaVersion: 1,
  status: 'scoping',
  description: 'Rules fixture',
  department: 'Operations',
  countries: ['Nigeria'],
};

async function seedUsers(testEnv) {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, 'users/admin@sunking.com'), {
      email: 'admin@sunking.com',
      role: 'admin',
      status: 'active',
      isActive: true,
    });
    await setDoc(doc(db, 'users/member@sunking.com'), {
      email: 'member@sunking.com',
      role: 'member',
      status: 'active',
      isActive: true,
    });
    await setDoc(doc(db, 'users/viewer@sunking.com'), {
      email: 'viewer@sunking.com',
      role: 'viewer',
      status: 'active',
      isActive: true,
    });
    await setDoc(doc(db, 'users/disabled@sunking.com'), {
      email: 'disabled@sunking.com',
      role: 'member',
      status: 'disabled',
      isActive: false,
    });
    await setDoc(doc(db, 'users/sparse@sunking.com'), {
      email: 'sparse@sunking.com',
      role: 'Admin',
    });
    await setDoc(doc(db, 'users/guest@sunking.com'), {
      email: 'guest@sunking.com',
      role: 'guest',
    });
    await setDoc(doc(db, 'users/labeled@sunking.com'), {
      email: 'labeled@sunking.com',
      role: 'Member',
    });
    await setDoc(doc(db, 'users/norole@sunking.com'), {
      email: 'norole@sunking.com',
      displayName: 'New account',
    });
    await setDoc(doc(db, 'org/settings'), { requirePreEnrollment: true });
    await setDoc(doc(db, 'preEnrolledUsers/invited@sunking.com'), {
      email: 'invited@sunking.com',
      role: 'Member',
      status: 'pending',
    });
    await setDoc(doc(db, 'requests/REQ-2026-000001'), REQUEST);
  });
}

describe('Firestore security rules', () => {
  let testEnv;

  beforeAll(async () => {
    testEnv = await initializeTestEnvironment({
      projectId: 'demo-bms-tracker',
      firestore: {
        rules: readFileSync('firestore.rules', 'utf8'),
      },
    });
    await seedUsers(testEnv);
  });

  afterAll(async () => {
    await testEnv.cleanup();
  });

  function dbFor(uid, email) {
    return testEnv.authenticatedContext(uid, { email, email_verified: true }).firestore();
  }

  it('lets an administrator load everything on People & access', async () => {
    const db = dbFor('admin-uid', 'admin@sunking.com');
    await assertSucceeds(getDocs(collection(db, 'users')));
    await assertSucceeds(getDocs(collection(db, 'preEnrolledUsers')));
    await assertSucceeds(
      getDocs(query(collection(db, 'userAuditLogs'), orderBy('timestamp', 'desc'), limit(40)))
    );
  });

  it('keeps the user audit log append-only and admin-only', async () => {
    const admin = dbFor('admin-uid', 'admin@sunking.com');
    const entry = { action: 'role_changed', performedBy: 'admin@sunking.com', timestamp: new Date() };
    await assertSucceeds(setDoc(doc(admin, 'userAuditLogs/a1'), entry));
    await assertFails(setDoc(doc(admin, 'userAuditLogs/a2'), { ...entry, performedBy: 'someone@sunking.com' }));
    await assertFails(updateDoc(doc(admin, 'userAuditLogs/a1'), { action: 'edited' }));
    await assertFails(deleteDoc(doc(admin, 'userAuditLogs/a1')));

    const member = dbFor('member-uid', 'member@sunking.com');
    await assertFails(getDocs(collection(member, 'userAuditLogs')));
    await assertFails(setDoc(doc(member, 'userAuditLogs/m1'), { ...entry, performedBy: 'member@sunking.com' }));
  });

  it('rejects an unauthenticated request read', async () => {
    const db = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, 'requests/REQ-2026-000001')));
  });

  describe('company accounts only', () => {
    beforeAll(async () => {
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const db = ctx.firestore();
        const active = { role: 'admin', status: 'active', isActive: true };
        await setDoc(doc(db, 'users/outsider@gmail.com'), { email: 'outsider@gmail.com', ...active });
        await setDoc(doc(db, 'users/glp@greenlightplanet.com'), { email: 'glp@greenlightplanet.com', ...active });
      });
    });

    it('lets a verified @greenlightplanet.com account read requests', async () => {
      const db = dbFor('glp-uid', 'glp@greenlightplanet.com');
      await assertSucceeds(getDoc(doc(db, 'requests/REQ-2026-000001')));
    });

    it('blocks another domain even with an active admin profile', async () => {
      const db = dbFor('outsider-uid', 'outsider@gmail.com');
      await assertFails(getDoc(doc(db, 'requests/REQ-2026-000001')));
      await assertFails(getDocs(collection(db, 'users')));
      await assertFails(getDoc(doc(db, 'org/settings')));
    });

    it('blocks a look-alike domain', async () => {
      const db = dbFor('fake-uid', 'admin@sunking.com.evil.io');
      await assertFails(getDocs(collection(db, 'users')));
    });

    it('blocks an unverified company email', async () => {
      const db = testEnv.authenticatedContext('admin-uid', { email: 'admin@sunking.com', email_verified: false }).firestore();
      await assertFails(getDoc(doc(db, 'requests/REQ-2026-000001')));
      await assertFails(getDocs(collection(db, 'users')));
    });
  });

  describe('what members may queue and count', () => {
    const event = (overrides = {}) => ({
      schemaVersion: 1,
      eventType: 'inquiry_sent',
      destination: 'follow_up',
      kind: 'follow_up',
      status: 'pending',
      attempts: 0,
      maxAttempts: 5,
      eventId: 'inquiry_sent:REQ-2026-000001:1',
      requestId: 'REQ-2026-000001',
      ticketNumber: 'REQ-2026-000001',
      payload: { event: 'inquiry_sent', subject: 'Question' },
      createdAt: serverTimestamp(),
      nextRetryAt: serverTimestamp(),
      leaseOwner: null,
      leaseExpiresAt: null,
      lastError: null,
      ...overrides,
    });
    const member = () => dbFor('member-uid', 'member@sunking.com');

    it('accepts the event the app queues for a real request', async () => {
      await assertSucceeds(setDoc(doc(member(), 'webhookOutbox/ok'), event()));
    });

    it('rejects events for no request, the digest, or with delivery state already set', async () => {
      const db = member();
      await assertFails(setDoc(doc(db, 'webhookOutbox/a'), event({ requestId: 'REQ-NOPE' })));
      await assertFails(setDoc(doc(db, 'webhookOutbox/b'), event({ requestId: null })));
      await assertFails(setDoc(doc(db, 'webhookOutbox/c'), event({ destination: 'digest' })));
      await assertFails(setDoc(doc(db, 'webhookOutbox/d'), event({ status: 'sent' })));
      await assertFails(setDoc(doc(db, 'webhookOutbox/e'), event({ attempts: 3 })));
      await assertFails(setDoc(doc(db, 'webhookOutbox/f'), event({ leaseOwner: 'me' })));
      await assertFails(setDoc(doc(db, 'webhookOutbox/g'), event({ url: 'https://example.org/hook' })));
    });

    it('lets members bump user and project counters but not request counters', async () => {
      const db = member();
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), 'metrics/app'), { requests: { total: 5 }, users: { active: 1 } });
      });
      const ok = writeBatch(db);
      ok.set(doc(db, 'metrics/app'), { 'users.preEnrolled': increment(1), updatedAt: serverTimestamp() }, { merge: true });
      await assertSucceeds(ok.commit());
      await assertSucceeds(updateDoc(doc(db, 'metrics/app'), { 'users.active': increment(1) }));
      await assertFails(updateDoc(doc(db, 'metrics/app'), { 'requests.total': 0 }));
      await assertFails(setDoc(doc(db, 'metrics/app'), { requests: { total: 0 } }, { merge: true }));
    });

    it('keeps the nightly reports and per-person counters to their own fields', async () => {
      const db = member();
      await assertFails(setDoc(doc(db, 'metrics/categories'), { total: 0 }));
      await assertFails(setDoc(doc(db, 'metrics/markets'), { rows: [] }));
      await assertSucceeds(
        setDoc(doc(db, 'metrics/user_amy_sunking_com'), { email: 'amy@sunking.com', totalAssigned: increment(1) }, { merge: true })
      );
      await assertFails(setDoc(doc(db, 'metrics/user_amy_sunking_com'), { role: 'admin' }, { merge: true }));
    });
  });

  it('lets a profile with only a role read requests', async () => {
    const db = dbFor('sparse-uid', 'sparse@sunking.com');
    await assertSucceeds(getDoc(doc(db, 'requests/REQ-2026-000001')));
  });

  it('lets a guest profile read requests', async () => {
    const db = dbFor('guest-uid', 'guest@sunking.com');
    await assertSucceeds(getDoc(doc(db, 'requests/REQ-2026-000001')));
    await assertFails(
      updateDoc(doc(db, 'requests/REQ-2026-000001'), { description: 'edited' })
    );
  });
  it('rejects a disabled user', async () => {
    const db = dbFor('disabled-uid', 'disabled@sunking.com');
    await assertFails(getDoc(doc(db, 'requests/REQ-2026-000001')));
  });

  it('lets a member update a request, record days, and bump metrics', async () => {
    const db = dbFor('member-uid', 'member@sunking.com');
    await assertSucceeds(
      updateDoc(doc(db, 'requests/REQ-2026-000001'), {
        status: 'wip',
        estimated_closure_days: 14,
        timeRequirementDays: 14,
      })
    );
    await assertSucceeds(
      setDoc(doc(db, 'metrics/app'), { updatedAt: new Date() }, { merge: true })
    );
    await assertSucceeds(
      setDoc(doc(db, 'metrics/user_member_example_com'), { totalAssigned: 1 }, { merge: true })
    );
  });
  it('keeps the requester status token out of reach of every client', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'requests/REQ-2026-000001'), { statusToken: 'a'.repeat(32) }, { merge: true });
    });
    const admin = dbFor('admin-uid', 'admin@sunking.com');
    const ref = doc(admin, 'requests/REQ-2026-000001');
    await assertFails(updateDoc(ref, { statusToken: 'b'.repeat(32) }));
    await assertSucceeds(setDoc(ref, { categoryTag: 'sales' }, { merge: true }));
  });

  it('lets an active viewer read and blocks mutation', async () => {
    const db = dbFor('viewer-uid', 'viewer@sunking.com');
    await assertSucceeds(getDoc(doc(db, 'requests/REQ-2026-000001')));
    await assertFails(
      updateDoc(doc(db, 'requests/REQ-2026-000001'), { description: 'edited' })
    );
  });

  it('blocks every client, including an administrator, from creating a request', async () => {
    const db = dbFor('admin-uid', 'admin@sunking.com');
    await assertFails(
      setDoc(doc(db, 'requests/REQ-2026-000002'), {
        ...REQUEST,
        ticketNumber: 'REQ-2026-000002',
      })
    );
  });

  it('lets a member enqueue a pending outbox event and blocks delivery updates', async () => {
    const db = dbFor('member-uid', 'member@sunking.com');
    const ref = doc(db, 'webhookOutbox/evt-rules-1');
    await assertSucceeds(
      setDoc(ref, {
        destination: 'confirmation',
        status: 'pending',
        eventId: 'evt-rules-1',
        requestId: 'REQ-2026-000001',
        payload: { event: 'task_created' },
      })
    );
    await assertFails(updateDoc(ref, { status: 'sent' }));
  });

  it('lets a Member label and a profile with no role read requests', async () => {
    const labeled = dbFor('labeled-uid', 'labeled@sunking.com');
    const norole = dbFor('norole-uid', 'norole@sunking.com');
    await assertSucceeds(getDoc(doc(labeled, 'requests/REQ-2026-000001')));
    await assertSucceeds(getDoc(doc(norole, 'requests/REQ-2026-000001')));
    await assertFails(
      updateDoc(doc(norole, 'requests/REQ-2026-000001'), { description: 'edited' })
    );
  });

  it('lets an invited account create its email profile and then read requests', async () => {
    const db = dbFor('invited-uid', 'invited@sunking.com');
    const batch = writeBatch(db);
    batch.set(doc(db, 'users/invited@sunking.com'), {
      uid: 'invited-uid',
      email: 'invited@sunking.com',
      role: 'member',
      status: 'active',
      isActive: true,
    });
    batch.delete(doc(db, 'preEnrolledUsers/invited@sunking.com'));
    await assertSucceeds(batch.commit());
    await assertSucceeds(getDoc(doc(db, 'requests/REQ-2026-000001')));
  });

  it('rejects a new account that grants itself admin or skips the invite', async () => {
    const invited = dbFor('other-uid', 'invited-admin@sunking.com');
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'preEnrolledUsers/invited-admin@sunking.com'), {
        email: 'invited-admin@sunking.com',
        role: 'viewer',
      });
    });
    await assertFails(
      setDoc(doc(invited, 'users/invited-admin@sunking.com'), {
        uid: 'other-uid',
        email: 'invited-admin@sunking.com',
        role: 'admin',
        status: 'active',
        isActive: true,
      })
    );
    const stranger = dbFor('stranger-uid', 'stranger@sunking.com');
    await assertFails(
      setDoc(doc(stranger, 'users/stranger@sunking.com'), {
        uid: 'stranger-uid',
        email: 'stranger@sunking.com',
        role: 'viewer',
        status: 'active',
        isActive: true,
      })
    );
    await assertFails(getDoc(doc(stranger, 'requests/REQ-2026-000001')));
  });

  it('lets an uninvited account join as a viewer when invites are turned off', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'org/settings'), { requirePreEnrollment: false });
    });
    const db = dbFor('open-uid', 'open@sunking.com');
    await assertSucceeds(
      setDoc(doc(db, 'users/open@sunking.com'), {
        uid: 'open-uid',
        email: 'open@sunking.com',
        role: 'viewer',
        status: 'active',
        isActive: true,
      })
    );
    await assertSucceeds(getDoc(doc(db, 'requests/REQ-2026-000001')));
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await deleteDoc(doc(context.firestore(), 'users/open@sunking.com'));
      await setDoc(doc(context.firestore(), 'org/settings'), { requirePreEnrollment: true });
    });
  });

  it('blocks a member from writing intake or counters', async () => {
    const db = dbFor('member-uid', 'member@sunking.com');
    await assertFails(
      setDoc(doc(db, 'intakeSubmissions/form-1'), { processingStatus: 'processed' })
    );
    await assertFails(setDoc(doc(db, 'counters/requestIds'), { sequences: { 2026: 1 } }));
  });

  it('shows the market and department reports to members and admins only, and lets no client write them', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      await setDoc(doc(db, 'metrics/markets'), { total: 1, rows: [] });
      await setDoc(doc(db, 'metrics/departments'), { total: 1, rows: [] });
      await setDoc(doc(db, 'metrics/app'), { requests: { total: 1 } });
    });
    const admin = dbFor('admin-uid', 'admin@sunking.com');
    const member = dbFor('member-uid', 'member@sunking.com');
    const viewer = dbFor('viewer-uid', 'viewer@sunking.com');

    for (const id of ['markets', 'departments']) {
      await assertSucceeds(getDoc(doc(admin, `metrics/${id}`)));
      await assertSucceeds(getDoc(doc(member, `metrics/${id}`)));
      await assertFails(getDoc(doc(viewer, `metrics/${id}`)));
      await assertFails(setDoc(doc(admin, `metrics/${id}`), { total: 99 }));
      await assertFails(setDoc(doc(member, `metrics/${id}`), { total: 99 }));
    }
    await assertSucceeds(getDoc(doc(viewer, 'metrics/app')));
    await assertSucceeds(setDoc(doc(member, 'metrics/app'), { updatedAt: new Date() }, { merge: true }));
  });
});

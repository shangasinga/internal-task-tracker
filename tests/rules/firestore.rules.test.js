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
    await setDoc(doc(db, 'users/admin@example.com'), {
      email: 'admin@example.com',
      role: 'admin',
      status: 'active',
      isActive: true,
    });
    await setDoc(doc(db, 'users/member@example.com'), {
      email: 'member@example.com',
      role: 'member',
      status: 'active',
      isActive: true,
    });
    await setDoc(doc(db, 'users/viewer@example.com'), {
      email: 'viewer@example.com',
      role: 'viewer',
      status: 'active',
      isActive: true,
    });
    await setDoc(doc(db, 'users/disabled@example.com'), {
      email: 'disabled@example.com',
      role: 'member',
      status: 'disabled',
      isActive: false,
    });
    await setDoc(doc(db, 'users/sparse@example.com'), {
      email: 'sparse@example.com',
      role: 'Admin',
    });
    await setDoc(doc(db, 'users/guest@example.com'), {
      email: 'guest@example.com',
      role: 'guest',
    });
    await setDoc(doc(db, 'users/labeled@example.com'), {
      email: 'labeled@example.com',
      role: 'Member',
    });
    await setDoc(doc(db, 'users/norole@example.com'), {
      email: 'norole@example.com',
      displayName: 'New account',
    });
    await setDoc(doc(db, 'org/settings'), { requirePreEnrollment: true });
    await setDoc(doc(db, 'preEnrolledUsers/invited@example.com'), {
      email: 'invited@example.com',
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
    return testEnv.authenticatedContext(uid, { email }).firestore();
  }

  it('lets an administrator load everything on People & access', async () => {
    const db = dbFor('admin-uid', 'admin@example.com');
    await assertSucceeds(getDocs(collection(db, 'users')));
    await assertSucceeds(getDocs(collection(db, 'preEnrolledUsers')));
    await assertSucceeds(
      getDocs(query(collection(db, 'userAuditLogs'), orderBy('timestamp', 'desc'), limit(40)))
    );
  });

  it('keeps the user audit log append-only and admin-only', async () => {
    const admin = dbFor('admin-uid', 'admin@example.com');
    const entry = { action: 'role_changed', performedBy: 'admin@example.com', timestamp: new Date() };
    await assertSucceeds(setDoc(doc(admin, 'userAuditLogs/a1'), entry));
    await assertFails(setDoc(doc(admin, 'userAuditLogs/a2'), { ...entry, performedBy: 'someone@example.com' }));
    await assertFails(updateDoc(doc(admin, 'userAuditLogs/a1'), { action: 'edited' }));
    await assertFails(deleteDoc(doc(admin, 'userAuditLogs/a1')));

    const member = dbFor('member-uid', 'member@example.com');
    await assertFails(getDocs(collection(member, 'userAuditLogs')));
    await assertFails(setDoc(doc(member, 'userAuditLogs/m1'), { ...entry, performedBy: 'member@example.com' }));
  });

  it('rejects an unauthenticated request read', async () => {
    const db = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, 'requests/REQ-2026-000001')));
  });

  it('lets a profile with only a role read requests', async () => {
    const db = dbFor('sparse-uid', 'sparse@example.com');
    await assertSucceeds(getDoc(doc(db, 'requests/REQ-2026-000001')));
  });

  it('lets a guest profile read requests', async () => {
    const db = dbFor('guest-uid', 'guest@example.com');
    await assertSucceeds(getDoc(doc(db, 'requests/REQ-2026-000001')));
    await assertFails(
      updateDoc(doc(db, 'requests/REQ-2026-000001'), { description: 'edited' })
    );
  });
  it('rejects a disabled user', async () => {
    const db = dbFor('disabled-uid', 'disabled@example.com');
    await assertFails(getDoc(doc(db, 'requests/REQ-2026-000001')));
  });

  it('lets a member update a request, record days, and bump metrics', async () => {
    const db = dbFor('member-uid', 'member@example.com');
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
    const admin = dbFor('admin-uid', 'admin@example.com');
    const ref = doc(admin, 'requests/REQ-2026-000001');
    await assertFails(updateDoc(ref, { statusToken: 'b'.repeat(32) }));
    await assertSucceeds(setDoc(ref, { categoryTag: 'sales' }, { merge: true }));
  });

  it('lets an active viewer read and blocks mutation', async () => {
    const db = dbFor('viewer-uid', 'viewer@example.com');
    await assertSucceeds(getDoc(doc(db, 'requests/REQ-2026-000001')));
    await assertFails(
      updateDoc(doc(db, 'requests/REQ-2026-000001'), { description: 'edited' })
    );
  });

  it('blocks every client, including an administrator, from creating a request', async () => {
    const db = dbFor('admin-uid', 'admin@example.com');
    await assertFails(
      setDoc(doc(db, 'requests/REQ-2026-000002'), {
        ...REQUEST,
        ticketNumber: 'REQ-2026-000002',
      })
    );
  });

  it('lets a member enqueue a pending outbox event and blocks delivery updates', async () => {
    const db = dbFor('member-uid', 'member@example.com');
    const ref = doc(db, 'webhookOutbox/evt-rules-1');
    await assertSucceeds(
      setDoc(ref, {
        destination: 'confirmation',
        status: 'pending',
        eventId: 'evt-rules-1',
      })
    );
    await assertFails(updateDoc(ref, { status: 'sent' }));
  });

  it('lets a Member label and a profile with no role read requests', async () => {
    const labeled = dbFor('labeled-uid', 'labeled@example.com');
    const norole = dbFor('norole-uid', 'norole@example.com');
    await assertSucceeds(getDoc(doc(labeled, 'requests/REQ-2026-000001')));
    await assertSucceeds(getDoc(doc(norole, 'requests/REQ-2026-000001')));
    await assertFails(
      updateDoc(doc(norole, 'requests/REQ-2026-000001'), { description: 'edited' })
    );
  });

  it('lets an invited account create its email profile and then read requests', async () => {
    const db = dbFor('invited-uid', 'invited@example.com');
    const batch = writeBatch(db);
    batch.set(doc(db, 'users/invited@example.com'), {
      uid: 'invited-uid',
      email: 'invited@example.com',
      role: 'member',
      status: 'active',
      isActive: true,
    });
    batch.delete(doc(db, 'preEnrolledUsers/invited@example.com'));
    await assertSucceeds(batch.commit());
    await assertSucceeds(getDoc(doc(db, 'requests/REQ-2026-000001')));
  });

  it('rejects a new account that grants itself admin or skips the invite', async () => {
    const invited = dbFor('other-uid', 'invited-admin@example.com');
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'preEnrolledUsers/invited-admin@example.com'), {
        email: 'invited-admin@example.com',
        role: 'viewer',
      });
    });
    await assertFails(
      setDoc(doc(invited, 'users/invited-admin@example.com'), {
        uid: 'other-uid',
        email: 'invited-admin@example.com',
        role: 'admin',
        status: 'active',
        isActive: true,
      })
    );
    const stranger = dbFor('stranger-uid', 'stranger@example.com');
    await assertFails(
      setDoc(doc(stranger, 'users/stranger@example.com'), {
        uid: 'stranger-uid',
        email: 'stranger@example.com',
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
    const db = dbFor('open-uid', 'open@example.com');
    await assertSucceeds(
      setDoc(doc(db, 'users/open@example.com'), {
        uid: 'open-uid',
        email: 'open@example.com',
        role: 'viewer',
        status: 'active',
        isActive: true,
      })
    );
    await assertSucceeds(getDoc(doc(db, 'requests/REQ-2026-000001')));
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await deleteDoc(doc(context.firestore(), 'users/open@example.com'));
      await setDoc(doc(context.firestore(), 'org/settings'), { requirePreEnrollment: true });
    });
  });

  it('blocks a member from writing intake or counters', async () => {
    const db = dbFor('member-uid', 'member@example.com');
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
    const admin = dbFor('admin-uid', 'admin@example.com');
    const member = dbFor('member-uid', 'member@example.com');
    const viewer = dbFor('viewer-uid', 'viewer@example.com');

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

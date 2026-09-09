import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  writeBatch,
  serverTimestamp,
  increment,
} from 'firebase/firestore';
import { db } from '../../firebaseConfig';
import { normalizeWpStatus, isWpDone } from '../constants/workPackageConstants';

/**
 * Normalize phaseTasks or projectTasks into a shared work-package shape.
 */
export function normalizeWorkPackage(id, data, source) {
  if (source === 'projectTasks') {
    return {
      id,
      projectId: data.projectId || '',
      phaseId: data.phaseId || null,
      title: data.title || data.taskName || 'Untitled',
      description: data.description || data.taskDescription || '',
      status: normalizeWpStatus(data.status || data.taskStatus),
      priority: data.priority || data.taskPriority || 'Medium',
      type: data.type || data.taskType || 'Task',
      assignees: data.assignedTo
        ? [data.assignedTo]
        : Array.isArray(data.taskAssignees)
          ? data.taskAssignees
          : [],
      dueDate: data.dueDate || data.taskDueDate || null,
      estimatedHours: data.estimatedHours ?? 0,
      actualHours: data.actualHours ?? 0,
      createdAt: data.createdAt || null,
      updatedAt: data.updatedAt || null,
      _sourceCollection: 'projectTasks',
    };
  }

  return {
    id,
    projectId: data.projectId || '',
    phaseId: data.phaseId || null,
    title: data.taskName || data.title || 'Untitled',
    description: data.taskDescription || data.description || '',
    status: normalizeWpStatus(data.taskStatus || data.status),
    priority: data.taskPriority || data.priority || 'Medium',
    type: data.taskType || data.type || 'Task',
    assignees: Array.isArray(data.taskAssignees)
      ? data.taskAssignees
      : data.assignedTo
        ? [data.assignedTo]
        : [],
    dueDate: data.taskDueDate || data.dueDate || null,
    estimatedHours: data.estimatedHours ?? 0,
    actualHours: data.actualHours ?? 0,
    createdAt: data.createdAt || null,
    updatedAt: data.updatedAt || null,
    _sourceCollection: 'phaseTasks',
  };
}

export async function fetchProjectById(projectId) {
  const snap = await getDoc(doc(db, 'projects', projectId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() };
}

export async function fetchProjectPhases(projectId) {
  try {
    const q = query(
      collection(db, 'projectPhases'),
      where('projectId', '==', projectId)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => {
        const ao = a.templateOrder ?? a.order ?? 999;
        const bo = b.templateOrder ?? b.order ?? 999;
        if (ao !== bo) return ao - bo;
        return (a.phaseName || '').localeCompare(b.phaseName || '');
      });
  } catch (err) {
    console.warn('fetchProjectPhases:', err.message);
    return [];
  }
}

/** Dual-read phaseTasks + projectTasks for a project (bounded). */
export async function fetchProjectWorkPackages(projectId, max = 200) {
  const results = [];
  const seen = new Set();

  try {
    const q1 = query(
      collection(db, 'phaseTasks'),
      where('projectId', '==', projectId),
      limit(max)
    );
    const snap1 = await getDocs(q1);
    snap1.docs.forEach((d) => {
      seen.add(d.id);
      results.push(normalizeWorkPackage(d.id, d.data(), 'phaseTasks'));
    });
  } catch (err) {
    console.warn('phaseTasks fetch:', err.message);
  }

  try {
    const q2 = query(
      collection(db, 'projectTasks'),
      where('projectId', '==', projectId),
      limit(max)
    );
    const snap2 = await getDocs(q2);
    snap2.docs.forEach((d) => {
      if (seen.has(d.id)) return;
      results.push(normalizeWorkPackage(d.id, d.data(), 'projectTasks'));
    });
  } catch (err) {
    console.warn('projectTasks fetch:', err.message);
  }

  return results.sort((a, b) => {
    const ta = a.createdAt?.toMillis?.() || 0;
    const tb = b.createdAt?.toMillis?.() || 0;
    return tb - ta;
  });
}

export async function fetchProjectHistory(projectId, max = 40) {
  try {
    const snap = await getDocs(collection(db, 'projects', projectId, 'history'));
    return snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => {
        const ta = a.timestamp?.toMillis?.() || 0;
        const tb = b.timestamp?.toMillis?.() || 0;
        return tb - ta;
      })
      .slice(0, max);
  } catch {
    return [];
  }
}

/** Full hub payload — few one-shot reads. */
export async function fetchProjectHub(projectId) {
  const [project, phases, workPackages, history] = await Promise.all([
    fetchProjectById(projectId),
    fetchProjectPhases(projectId),
    fetchProjectWorkPackages(projectId),
    fetchProjectHistory(projectId),
  ]);
  if (!project) return null;

  const progress = computeProjectProgress(phases, workPackages);
  return { project, phases, workPackages, history, progress };
}

export function computePhaseProgress(phaseId, workPackages) {
  const items = workPackages.filter((wp) => wp.phaseId === phaseId);
  if (!items.length) {
    return { total: 0, done: 0, percent: 0 };
  }
  const done = items.filter((wp) => isWpDone(wp.status)).length;
  return {
    total: items.length,
    done,
    percent: Math.round((done / items.length) * 100),
  };
}

export function computeProjectProgress(phases, workPackages) {
  const total = workPackages.length;
  const done = workPackages.filter((wp) => isWpDone(wp.status)).length;
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;

  const byPhase = {};
  phases.forEach((p) => {
    byPhase[p.id] = computePhaseProgress(p.id, workPackages);
  });

  const unassigned = workPackages.filter((wp) => !wp.phaseId);
  if (unassigned.length) {
    byPhase._unassigned = {
      total: unassigned.length,
      done: unassigned.filter((wp) => isWpDone(wp.status)).length,
      percent: Math.round(
        (unassigned.filter((wp) => isWpDone(wp.status)).length / unassigned.length) * 100
      ),
    };
  }

  const byStatus = {};
  workPackages.forEach((wp) => {
    const s = normalizeWpStatus(wp.status);
    byStatus[s] = (byStatus[s] || 0) + 1;
  });

  return { total, done, percent, byPhase, byStatus };
}

export async function updateWorkPackageStatus({
  workPackage,
  newStatus,
  performedBy,
}) {
  const status = normalizeWpStatus(newStatus);
  const col = workPackage._sourceCollection || 'phaseTasks';
  const ref = doc(db, col, workPackage.id);
  const prev = normalizeWpStatus(workPackage.status);

  const batch = writeBatch(db);
  if (col === 'phaseTasks') {
    batch.update(ref, {
      taskStatus: status,
      updatedAt: serverTimestamp(),
      updatedBy: performedBy || '',
    });
  } else {
    batch.update(ref, {
      status,
      updatedAt: serverTimestamp(),
      updatedBy: performedBy || '',
    });
  }

  // Light stats bump on parent phase when completing
  if (workPackage.phaseId && prev !== status) {
    const phaseRef = doc(db, 'projectPhases', workPackage.phaseId);
    const wasDone = isWpDone(prev);
    const nowDone = isWpDone(status);
    if (!wasDone && nowDone) {
      batch.update(phaseRef, {
        'stats.completedTasks': increment(1),
        'stats.openTasks': increment(-1),
      });
    } else if (wasDone && !nowDone) {
      batch.update(phaseRef, {
        'stats.completedTasks': increment(-1),
        'stats.openTasks': increment(1),
      });
    }
  }

  if (workPackage.projectId) {
    const historyRef = doc(collection(db, 'projects', workPackage.projectId, 'history'));
    batch.set(historyRef, {
      event: 'Work package status changed',
      from: prev,
      to: status,
      workPackageId: workPackage.id,
      workPackageTitle: workPackage.title,
      user: performedBy || '',
      timestamp: serverTimestamp(),
    });
  }

  await batch.commit();
  return { ...workPackage, status };
}

/** Recent delivery work packages for dashboard (bounded). */
export async function fetchRecentWorkPackages(max = 12) {
  const results = [];
  try {
    const snap = await getDocs(
      query(collection(db, 'phaseTasks'), orderBy('createdAt', 'desc'), limit(max))
    );
    snap.docs.forEach((d) => {
      results.push(normalizeWorkPackage(d.id, d.data(), 'phaseTasks'));
    });
  } catch {
    try {
      const snap = await getDocs(query(collection(db, 'phaseTasks'), limit(max)));
      snap.docs.forEach((d) => {
        results.push(normalizeWorkPackage(d.id, d.data(), 'phaseTasks'));
      });
    } catch (err) {
      console.warn('fetchRecentWorkPackages:', err.message);
    }
  }
  return results;
}

export async function fetchMyWorkPackages(email, max = 25) {
  if (!email) return [];
  const all = await fetchRecentWorkPackages(80);
  const me = email.toLowerCase();
  return all
    .filter((wp) =>
      (wp.assignees || []).some((a) => String(a).toLowerCase().includes(me))
    )
    .slice(0, max);
}

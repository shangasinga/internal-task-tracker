import {
  addDoc,
  collection,
  doc,
  getDocs,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../../firebaseConfig';
import { getIntakeDocRef } from '../utils/requestUtils';

function stampMillis(value) {
  try {
    if (typeof value?.toMillis === 'function') {
      const millis = value.toMillis();
      return Number.isFinite(millis) ? millis : 0;
    }
    if (value instanceof Date) return value.getTime() || 0;
    if (typeof value === 'string' || typeof value === 'number') {
      const parsed = Date.parse(value);
      return Number.isFinite(parsed) ? parsed : 0;
    }
  } catch {
    return 0;
  }
  return 0;
}

export function parseLoggedHours(value) {
  const hours = Number(String(value ?? '').trim());
  if (!Number.isFinite(hours) || hours <= 0 || hours > 24) return null;
  return Math.round(hours * 100) / 100;
}

async function writeActivity(batch, requestRef, payload) {
  const activityRef = doc(collection(requestRef, 'activity'));
  batch.set(activityRef, {
    ...payload,
    timestamp: serverTimestamp(),
  });
}

export async function notifyRecipient({
  recipientEmail,
  title,
  body,
  requestId,
  ticketNumber,
  actorEmail,
}) {
  const recipient = String(recipientEmail || '').trim().toLowerCase();
  const actor = String(actorEmail || '').trim().toLowerCase();
  if (!recipient || recipient === actor) return;
  try {
    await addDoc(collection(db, 'notifications'), {
      recipientEmail: recipient,
      title: String(title || 'Request update').slice(0, 140),
      body: String(body || '').slice(0, 280),
      requestId: requestId || '',
      ticketNumber: ticketNumber || '',
      actorEmail: actor,
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Notification skipped:', err.message);
  }
}

export async function listRequestComments(row) {
  const requestRef = getIntakeDocRef(db, row);
  const snap = await getDocs(collection(requestRef, 'comments'));
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => stampMillis(b.createdAt) - stampMillis(a.createdAt));
}

export async function addRequestComment({ row, body, currentUserEmail }) {
  const text = String(body || '').trim();
  if (!text) throw new Error('Write a comment before saving.');
  if (text.length > 4000) throw new Error('Comments are limited to 4,000 characters.');
  const requestRef = getIntakeDocRef(db, row);
  const batch = writeBatch(db);
  const commentRef = doc(collection(requestRef, 'comments'));
  batch.set(commentRef, {
    body: text,
    authorEmail: String(currentUserEmail || '').toLowerCase(),
    createdAt: serverTimestamp(),
  });
  writeActivity(batch, requestRef, {
    type: 'comment',
    notes: text.slice(0, 280),
    user: currentUserEmail || '',
  });
  await batch.commit();
  await notifyRecipient({
    recipientEmail: row.assigned_to || row.assignedTo,
    title: `Comment on ${row.ticketNumber || row.row_id || 'a request'}`,
    body: text.slice(0, 180),
    requestId: row.id,
    ticketNumber: row.ticketNumber || row.row_id || '',
    actorEmail: currentUserEmail,
  });
}

export async function listRequestTimeLogs(row) {
  const requestRef = getIntakeDocRef(db, row);
  const snap = await getDocs(collection(requestRef, 'timeLogs'));
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => stampMillis(b.loggedAt) - stampMillis(a.loggedAt));
}

export async function addRequestTimeLog({ row, hours, note, currentUserEmail }) {
  const parsed = parseLoggedHours(hours);
  if (parsed == null) throw new Error('Enter hours greater than 0 and up to 24.');
  const text = String(note || '').trim().slice(0, 500);
  const requestRef = getIntakeDocRef(db, row);
  const batch = writeBatch(db);
  const logRef = doc(collection(requestRef, 'timeLogs'));
  batch.set(logRef, {
    hours: parsed,
    note: text,
    userEmail: String(currentUserEmail || '').toLowerCase(),
    loggedAt: serverTimestamp(),
  });
  writeActivity(batch, requestRef, {
    type: 'time_logged',
    hours: parsed,
    notes: text,
    user: currentUserEmail || '',
  });
  await batch.commit();
}

export async function setRequestFlags({
  row,
  needsClarification,
  needsRework,
  reason,
  currentUserEmail,
}) {
  const text = String(reason || '').trim().slice(0, 500);
  const requestRef = getIntakeDocRef(db, row);
  const batch = writeBatch(db);
  batch.set(
    requestRef,
    {
      needsClarification: !!needsClarification,
      needsRework: !!needsRework,
      flagReason: text,
      updated_at: serverTimestamp(),
      updated_by: currentUserEmail || '',
    },
    { merge: true }
  );
  writeActivity(batch, requestRef, {
    type: 'flag',
    needsClarification: !!needsClarification,
    needsRework: !!needsRework,
    notes: text,
    user: currentUserEmail || '',
  });
  await batch.commit();
}

export async function listRequestAttachments(row) {
  const requestRef = getIntakeDocRef(db, row);
  const snap = await getDocs(collection(requestRef, 'attachments'));
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => stampMillis(b.uploadedAt) - stampMillis(a.uploadedAt));
}

export async function saveRequestAttachment({ row, file, currentUserEmail }) {
  const requestRef = getIntakeDocRef(db, row);
  const batch = writeBatch(db);
  const attachmentRef = doc(collection(requestRef, 'attachments'));
  batch.set(attachmentRef, {
    fileName: file.fileName,
    bytes: file.bytes,
    mimeType: file.mimeType || '',
    url: file.url,
    publicId: file.publicId,
    resourceType: file.resourceType || 'raw',
    uploadedBy: String(currentUserEmail || '').toLowerCase(),
    uploadedAt: serverTimestamp(),
  });
  writeActivity(batch, requestRef, {
    type: 'attachment',
    fileName: file.fileName,
    notes: 'Added',
    user: currentUserEmail || '',
  });
  await batch.commit();
  return attachmentRef.id;
}

export async function removeRequestAttachment({ row, attachment, currentUserEmail }) {
  const requestRef = getIntakeDocRef(db, row);
  const batch = writeBatch(db);
  batch.delete(doc(requestRef, 'attachments', attachment.id));
  writeActivity(batch, requestRef, {
    type: 'attachment',
    fileName: attachment.fileName || '',
    notes: 'Removed',
    user: currentUserEmail || '',
  });
  await batch.commit();
}

export async function listRequestCommunications(row) {
  const requestRef = getIntakeDocRef(db, row);
  const snap = await getDocs(collection(requestRef, 'communications'));
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => stampMillis(b.createdAt) - stampMillis(a.createdAt));
}

export async function recordCommunication({ row, communication }) {
  const requestRef = getIntakeDocRef(db, row);
  await addDoc(collection(requestRef, 'communications'), {
    kind: communication.kind || 'follow_up',
    to: communication.to || [],
    cc: communication.cc || [],
    subject: communication.subject || '',
    textBody: String(communication.textBody || '').slice(0, 8000),
    status: communication.status || 'queued',
    errorMessage: communication.errorMessage || '',
    createdBy: communication.createdBy || '',
    createdAt: serverTimestamp(),
  });
}

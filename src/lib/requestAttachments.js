const SIGN_URL = 'https://us-central1-bms-task-mgt.cloudfunctions.net/cloudinarySign';
const DELETE_URL = 'https://us-central1-bms-task-mgt.cloudfunctions.net/cloudinaryDelete';
const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_EXT = new Set(['pdf', 'txt', 'csv', 'docx', 'xlsx', 'png', 'jpg', 'jpeg', 'webp']);

function extensionOf(name) {
  const parts = String(name || '').toLowerCase().split('.');
  return parts.length > 1 ? parts.pop() : '';
}

export function assertAttachmentFile(file) {
  if (!file) throw new Error('Choose a file.');
  const ext = extensionOf(file.name);
  if (!ALLOWED_EXT.has(ext)) {
    throw new Error('Use a PDF, text, CSV, Word, Excel, or image file.');
  }
  if (!file.size || file.size > MAX_BYTES) {
    throw new Error('Each file must be 5 MB or smaller.');
  }
}

export async function uploadAttachmentFile(file, idToken) {
  assertAttachmentFile(file);
  const signRes = await fetch(SIGN_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      filename: file.name,
      bytes: file.size,
      mimeType: file.type || '',
    }),
  });
  const signed = await signRes.json().catch(() => ({}));
  if (!signRes.ok || !signed.ok) {
    throw new Error(signed.error || 'File upload is not available right now.');
  }

  const resourceType = String(file.type || '').startsWith('image/') ? 'image' : 'raw';
  const form = new FormData();
  form.append('file', file);
  form.append('api_key', signed.apiKey);
  form.append('timestamp', String(signed.timestamp));
  form.append('signature', signed.signature);
  form.append('folder', signed.folder);

  const uploadRes = await fetch(
    `https://api.cloudinary.com/v1_1/${signed.cloudName}/${resourceType}/upload`,
    { method: 'POST', body: form }
  );
  const uploaded = await uploadRes.json().catch(() => ({}));
  if (!uploadRes.ok || !uploaded.secure_url) {
    throw new Error(uploaded?.error?.message || 'The file could not be uploaded.');
  }

  return {
    fileName: file.name,
    bytes: file.size,
    mimeType: file.type || '',
    url: uploaded.secure_url,
    publicId: uploaded.public_id,
    resourceType,
  };
}

export async function deleteAttachmentFile(file, idToken) {
  if (!file?.publicId) return;
  const res = await fetch(DELETE_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      publicId: file.publicId,
      resourceType: file.resourceType || 'raw',
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.ok === false) {
    throw new Error(body.error || 'The file could not be removed from storage.');
  }
}

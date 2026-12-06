import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { db } from '../../../firebaseConfig';
import { normalizeRequest } from '../../utils/requestUtils';
import { normalizeImplementationDocumentation } from '../../constants/implementationDocs';
import { displayText } from '../../utils/displayText';

export const MAX_SIMILAR = 5;
const MAX_QUERY_WORDS = 10;
const CANDIDATES = 15;
const MIN_SCORE = 2;
const MAX_LINKS = 3;
const MAX_WORD = 15;

/** Keep in step with TOPIC_IGNORED in functions/src/shared/requestIndex.ts. */
export const IGNORED = new Set([
  'the', 'and', 'for', 'to', 'of', 'in', 'on', 'is', 'be', 'with', 'by', 'at', 'or', 'as', 'it', 'this', 'that',
  'from', 'are', 'we', 'our', 'will', 'can', 'so', 'if', 'all', 'into', 'not', 'request', 'requests', 'need',
  'needs', 'please', 'kindly', 'team', 'would', 'like', 'new', 'update', 'issue', 'help', 'also', 'able', 'have',
  'has', 'there', 'when', 'which', 'they', 'them', 'their', 'should', 'could', 'been', 'being', 'more', 'some',
  'other', 'using', 'used', 'use', 'via', 'per', 'etc', 'want', 'make', 'get', 'you', 'your', 'any', 'one',
]);

function wordsOf(value) {
  return String(displayText(value) || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 3 && !IGNORED.has(word) && !/^\d+$/.test(word))
    .map((word) => word.slice(0, MAX_WORD));
}

/**
 * Words that describe what a request is about. Title, type and systems come
 * first and count double; description words fill the rest, longest first.
 */
export function similarityWords(row) {
  const primary = [
    ...wordsOf(row?.title),
    ...wordsOf(row?.type || row?.improvement_type || row?.requestType),
    ...wordsOf(row?.systems_involved || row?.systemsInvolved),
  ];
  const secondary = wordsOf(row?.description || row?.improvement_description).sort((a, b) => b.length - a.length);
  const primarySet = new Set(primary);
  const all = [...new Set([...primary, ...secondary])].slice(0, MAX_QUERY_WORDS);
  return { all, primary: primarySet };
}

function safeUrl(value) {
  const url = String(value || '').trim();
  return /^https?:\/\//i.test(url) ? url : '';
}

/** Up to three http(s) links saved in a request's implementation documentation. */
export function documentationLinks(raw) {
  const docs = normalizeImplementationDocumentation(raw);
  const links = [
    { label: 'Zendesk', url: safeUrl(docs.zendesk.ticketUrl) },
    { label: docs.zapier.zapName || 'Zap', url: safeUrl(docs.zapier.zapUrl) },
    { label: docs.make.scenarioName || 'Make scenario', url: safeUrl(docs.make.scenarioUrl) },
    ...docs.additionalTools.flatMap((tool) =>
      tool.links.map((link) => ({ label: link.label || tool.customSoftwareName || 'Link', url: safeUrl(link.url) }))
    ),
  ];
  return links.filter((link) => link.url).slice(0, MAX_LINKS);
}

/** Ranks solved candidates by how many of the request's words they share. */
export function rankSimilar(row, candidates, words = similarityWords(row)) {
  return candidates
    .filter((candidate) => candidate.id !== row?.id)
    .map((candidate) => {
      const keywords = new Set(candidate.keywords || []);
      const matched = words.all.filter((word) => keywords.has(word));
      const score = matched.reduce((sum, word) => sum + (words.primary.has(word) ? 2 : 1), 0);
      return { ...candidate, matched, score };
    })
    .filter((candidate) => candidate.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score || (b.solvedMillis || 0) - (a.solvedMillis || 0))
    .slice(0, MAX_SIMILAR);
}

function millis(value) {
  if (value?.toMillis) return value.toMillis();
  const parsed = Date.parse(String(value || ''));
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Solved requests that look like this one, with the links saved on them. One query, at most 15 reads. */
export async function fetchSimilarSolved(row) {
  const words = similarityWords(row);
  if (!words.all.length) return [];
  const snap = await getDocs(
    query(
      collection(db, 'requests'),
      where('statusKey', '==', 'solved'),
      where('topicWords', 'array-contains-any', words.all),
      orderBy('submittedAt', 'desc'),
      limit(CANDIDATES)
    )
  );
  const candidates = snap.docs.map((docSnap) => {
    const data = docSnap.data() || {};
    const request = normalizeRequest({ id: docSnap.id, ...data, _sourceCollection: 'requests' });
    return {
      id: docSnap.id,
      ticketNumber: request.ticketNumber || docSnap.id,
      title: displayText(request.title) || request.ticketNumber || docSnap.id,
      solver: String(data.assigned_to || data.assignedTo || '').toLowerCase(),
      solvedMillis: millis(data.solvedAt) || millis(data.updated_at),
      links: documentationLinks(data.implementationDocumentation),
      keywords: Array.isArray(data.topicWords) ? data.topicWords : [],
    };
  });
  return rankSimilar(row, candidates, words);
}

const UUID_PATTERN = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const DEEZER_ID_PATTERN = '[1-9][0-9]{0,14}';

/**
 * Matches inline review mention tokens:
 *   @[Display Name](user:<uuid>)
 *   #[Album Title](album:<uuid>)
 *   #[Album Title](deezer:<positive-int>)
 * Backslash escapes (`\]` and `\\`) are supported inside `[...]`.
 *
 * The label alternatives must stay disjoint (an escape pair, or any char that is not a backslash,
 * `]` or newline): if a backslash could match both, a long run of backslashes would backtrack
 * exponentially and hang the server (ReDoS).
 */
const MENTION_LABEL_PATTERN = '(?:\\\\[^\\r\\n]|[^\\\\\\]\\r\\n])+';
const MENTION_TOKEN_REGEX = new RegExp(
  `(@)\\[(${MENTION_LABEL_PATTERN})\\]\\(user:(${UUID_PATTERN})\\)|(#)\\[(${MENTION_LABEL_PATTERN})\\]\\((?:(album):(${UUID_PATTERN})|(deezer):(${DEEZER_ID_PATTERN}))\\)`,
  'gi',
);

const TRIGGER_PRECEDING_ALLOWED = /[\s([{"'“‘—–-]/;
const NO_TRAILING_SPACE_BEFORE = /^[\s.,;:!?)\]}"'”’]/;
const MAX_INLINE_TRIGGER_QUERY_LENGTH = 40;

export type ReviewMentionToken =
  | { kind: 'user'; userId: string; label: string }
  | { kind: 'album'; albumId: string; label: string }
  | { kind: 'deezer'; deezerId: number; label: string };

export type ReviewTextSegment =
  | { kind: 'text'; text: string }
  | { kind: 'mention'; token: ReviewMentionToken; raw: string };

export interface EditorMentionSpan {
  start: number;
  end: number;
  token: ReviewMentionToken;
}

export interface EditorMentionDoc {
  displayText: string;
  spans: EditorMentionSpan[];
}

export interface ActiveMentionTrigger {
  trigger: '@' | '#';
  start: number;
  end: number;
  query: string;
}

export interface ResolvedMentionUser {
  username: string;
  displayName: string;
}

export interface ResolvedMentionAlbum {
  id: string;
  title: string;
}

export interface ResolvedReviewMentions {
  users: Record<string, ResolvedMentionUser>;
  albums: Record<string, ResolvedMentionAlbum>;
  deezerAlbums?: Record<number, ResolvedMentionAlbum>;
}

export type MentionUserRelation = 'both' | 'following' | 'group' | 'other';

export interface MentionUserCandidate {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  avatarColor: string;
}

export interface MentionUserSuggestion extends MentionUserCandidate {
  relation: MentionUserRelation;
}

export interface MentionAlbumSuggestion {
  albumId: string | null;
  deezerId: number;
  title: string;
  artist: string;
  year: number | null;
  coverUrl: string | null;
}

function escapeMentionLabel(label: string): string {
  const cleaned = label.replace(/[\r\n]+/g, ' ').trim();
  return cleaned.replace(/\\/g, '\\\\').replace(/\]/g, '\\]');
}

function unescapeMentionLabel(escaped: string): string {
  return escaped.replace(/\\(.)/g, '$1');
}

export function formatReviewMentionToken(token: ReviewMentionToken): string {
  const escaped = escapeMentionLabel(token.label);
  switch (token.kind) {
    case 'user':
      return `@[${escaped}](user:${token.userId.toLowerCase()})`;
    case 'album':
      return `#[${escaped}](album:${token.albumId.toLowerCase()})`;
    case 'deezer':
      return `#[${escaped}](deezer:${token.deezerId})`;
  }
}

export function getMentionDisplayText(
  token: ReviewMentionToken,
  mode: 'editor' | 'read' | 'plain' = 'read',
): string {
  if (mode === 'editor' && token.kind === 'user') {
    return `@${token.label}`;
  }
  return token.label;
}

export function parseReviewMentions(raw: string): ReviewTextSegment[] {
  if (!raw) {
    return [];
  }

  const segments: ReviewTextSegment[] = [];
  let lastIndex = 0;

  MENTION_TOKEN_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null = MENTION_TOKEN_REGEX.exec(raw);

  while (match !== null) {
    const matchStart = match.index;
    const matchedRaw = match[0];

    if (matchStart > lastIndex) {
      segments.push({ kind: 'text', text: raw.slice(lastIndex, matchStart) });
    }

    const isUser = match[1] === '@';
    if (isUser) {
      const label = unescapeMentionLabel(match[2] ?? '').trim();
      const userId = (match[3] ?? '').toLowerCase();
      if (label) {
        segments.push({
          kind: 'mention',
          token: { kind: 'user', userId, label },
          raw: matchedRaw,
        });
      } else {
        segments.push({ kind: 'text', text: matchedRaw });
      }
    } else {
      const label = unescapeMentionLabel(match[5] ?? '').trim();
      const albumKind = match[6]?.toLowerCase();
      const albumId = match[7]?.toLowerCase();
      const deezerKind = match[8]?.toLowerCase();
      const deezerRaw = match[9];

      if (label && albumKind === 'album' && albumId) {
        segments.push({
          kind: 'mention',
          token: { kind: 'album', albumId, label },
          raw: matchedRaw,
        });
      } else if (label && deezerKind === 'deezer' && deezerRaw) {
        const deezerId = Number.parseInt(deezerRaw, 10);
        if (Number.isSafeInteger(deezerId) && deezerId > 0) {
          segments.push({
            kind: 'mention',
            token: { kind: 'deezer', deezerId, label },
            raw: matchedRaw,
          });
        } else {
          segments.push({ kind: 'text', text: matchedRaw });
        }
      } else {
        segments.push({ kind: 'text', text: matchedRaw });
      }
    }

    lastIndex = matchStart + matchedRaw.length;
    match = MENTION_TOKEN_REGEX.exec(raw);
  }

  if (lastIndex < raw.length) {
    segments.push({ kind: 'text', text: raw.slice(lastIndex) });
  }

  return segments;
}

export function stripReviewMentionsToPlainText(raw: string): string {
  if (!raw) {
    return '';
  }

  return parseReviewMentions(raw)
    .map((segment) =>
      segment.kind === 'text' ? segment.text : getMentionDisplayText(segment.token, 'plain'),
    )
    .join('');
}

export function extractReviewMentionIds(bodies: readonly (string | null | undefined)[]): {
  userIds: string[];
  albumIds: string[];
  deezerIds: number[];
} {
  const userIdSet = new Set<string>();
  const albumIdSet = new Set<string>();
  const deezerIdSet = new Set<number>();

  for (const body of bodies) {
    if (!body) {
      continue;
    }
    for (const segment of parseReviewMentions(body)) {
      if (segment.kind !== 'mention') {
        continue;
      }
      if (segment.token.kind === 'user') {
        userIdSet.add(segment.token.userId);
      } else if (segment.token.kind === 'album') {
        albumIdSet.add(segment.token.albumId);
      } else {
        deezerIdSet.add(segment.token.deezerId);
      }
    }
  }

  return {
    userIds: Array.from(userIdSet),
    albumIds: Array.from(albumIdSet),
    deezerIds: Array.from(deezerIdSet),
  };
}

export function sanitizeReviewMentionsWithValidTargets(
  raw: string,
  validUserIds: ReadonlySet<string>,
  validAlbumIds: ReadonlySet<string>,
  deezerToLocalAlbumId?: ReadonlyMap<number, string>,
): { body: string; mentionedUserIds: string[] } {
  const mentionedSet = new Set<string>();
  const parts: string[] = [];

  for (const segment of parseReviewMentions(raw)) {
    if (segment.kind === 'text') {
      parts.push(segment.text);
      continue;
    }

    const token = segment.token;
    if (token.kind === 'user') {
      if (validUserIds.has(token.userId)) {
        mentionedSet.add(token.userId);
        parts.push(formatReviewMentionToken(token));
      } else {
        parts.push(token.label);
      }
    } else if (token.kind === 'album') {
      if (validAlbumIds.has(token.albumId)) {
        parts.push(formatReviewMentionToken(token));
      } else {
        parts.push(token.label);
      }
    } else {
      const upgradedAlbumId = deezerToLocalAlbumId?.get(token.deezerId);
      if (upgradedAlbumId) {
        parts.push(
          formatReviewMentionToken({
            kind: 'album',
            albumId: upgradedAlbumId,
            label: token.label,
          }),
        );
      } else if (Number.isSafeInteger(token.deezerId) && token.deezerId > 0) {
        parts.push(formatReviewMentionToken(token));
      } else {
        parts.push(token.label);
      }
    }
  }

  return {
    body: parts.join(''),
    mentionedUserIds: Array.from(mentionedSet),
  };
}

export function parseRawToEditorDoc(raw: string): EditorMentionDoc {
  const segments = parseReviewMentions(raw);
  let displayText = '';
  const spans: EditorMentionSpan[] = [];

  for (const segment of segments) {
    if (segment.kind === 'text') {
      displayText += segment.text;
    } else {
      const start = displayText.length;
      const shown = getMentionDisplayText(segment.token, 'editor');
      displayText += shown;
      spans.push({
        start,
        end: start + shown.length,
        token: segment.token,
      });
    }
  }

  return { displayText, spans };
}

export function serializeEditorDoc(doc: EditorMentionDoc): string {
  if (doc.spans.length === 0) {
    return doc.displayText;
  }

  const sorted = [...doc.spans].sort((a, b) => a.start - b.start);
  let cursor = 0;
  let result = '';

  for (const span of sorted) {
    if (span.start < cursor || span.end > doc.displayText.length) {
      continue;
    }
    if (span.start > cursor) {
      result += doc.displayText.slice(cursor, span.start);
    }
    result += formatReviewMentionToken(span.token);
    cursor = span.end;
  }

  if (cursor < doc.displayText.length) {
    result += doc.displayText.slice(cursor);
  }

  return result;
}

export function applyDisplayTextEdit(
  prev: EditorMentionDoc,
  nextDisplayText: string,
): EditorMentionDoc {
  if (prev.displayText === nextDisplayText) {
    return prev;
  }

  const oldText = prev.displayText;
  const oldLen = oldText.length;
  const newLen = nextDisplayText.length;

  let prefixLen = 0;
  const minLen = Math.min(oldLen, newLen);
  while (prefixLen < minLen && oldText.charCodeAt(prefixLen) === nextDisplayText.charCodeAt(prefixLen)) {
    prefixLen += 1;
  }

  let suffixLen = 0;
  while (
    suffixLen < minLen - prefixLen &&
    oldText.charCodeAt(oldLen - 1 - suffixLen) === nextDisplayText.charCodeAt(newLen - 1 - suffixLen)
  ) {
    suffixLen += 1;
  }

  const editStart = prefixLen;
  const editOldEnd = oldLen - suffixLen;
  const delta = newLen - oldLen;

  const nextSpans: EditorMentionSpan[] = [];
  for (const span of prev.spans) {
    if (span.end <= editStart) {
      nextSpans.push({ ...span });
    } else if (span.start >= editOldEnd) {
      nextSpans.push({
        ...span,
        start: span.start + delta,
        end: span.end + delta,
      });
    }
    // Any span overlapped/edited inside degrades naturally to plain text.
  }

  return {
    displayText: nextDisplayText,
    spans: nextSpans,
  };
}

export function insertMentionInDoc(
  doc: EditorMentionDoc,
  rangeStart: number,
  rangeEnd: number,
  token: ReviewMentionToken,
): { doc: EditorMentionDoc; nextCursor: number } {
  const safeStart = Math.max(0, Math.min(rangeStart, doc.displayText.length));
  const safeEnd = Math.max(safeStart, Math.min(rangeEnd, doc.displayText.length));

  const before = doc.displayText.slice(0, safeStart);
  const after = doc.displayText.slice(safeEnd);
  const shown = getMentionDisplayText(token, 'editor');
  const needsTrailingSpace = after.length === 0 || !NO_TRAILING_SPACE_BEFORE.test(after);
  const insertedText = needsTrailingSpace ? `${shown} ` : shown;

  const nextDisplayText = `${before}${insertedText}${after}`;
  const delta = insertedText.length - (safeEnd - safeStart);

  const nextSpans: EditorMentionSpan[] = [];
  for (const span of doc.spans) {
    if (span.end <= safeStart) {
      nextSpans.push({ ...span });
    } else if (span.start >= safeEnd) {
      nextSpans.push({
        ...span,
        start: span.start + delta,
        end: span.end + delta,
      });
    }
  }

  nextSpans.push({
    start: safeStart,
    end: safeStart + shown.length,
    token,
  });
  nextSpans.sort((a, b) => a.start - b.start);

  return {
    doc: {
      displayText: nextDisplayText,
      spans: nextSpans,
    },
    nextCursor: safeStart + insertedText.length,
  };
}

export function detectActiveMentionTrigger(
  displayText: string,
  cursorPos: number,
  spans: readonly EditorMentionSpan[],
): ActiveMentionTrigger | null {
  if (cursorPos < 1 || cursorPos > displayText.length) {
    return null;
  }

  // Never trigger inside an already-resolved mention span.
  for (const span of spans) {
    if (cursorPos > span.start && cursorPos <= span.end) {
      return null;
    }
  }

  const beforeCursor = displayText.slice(0, cursorPos);
  let scanIdx = beforeCursor.length - 1;

  while (scanIdx >= 0) {
    const ch = beforeCursor[scanIdx]!;
    if (ch === '@' || ch === '#') {
      // Stop if the trigger character sits inside an existing span.
      if (spans.some((span) => scanIdx >= span.start && scanIdx < span.end)) {
        return null;
      }

      if (scanIdx > 0 && !TRIGGER_PRECEDING_ALLOWED.test(beforeCursor[scanIdx - 1]!)) {
        return null;
      }

      const query = beforeCursor.slice(scanIdx + 1);
      if (query.length > MAX_INLINE_TRIGGER_QUERY_LENGTH) {
        return null;
      }

      return {
        trigger: ch,
        start: scanIdx,
        end: cursorPos,
        query,
      };
    }

    if (/\s/.test(ch)) {
      return null;
    }

    scanIdx -= 1;
  }

  return null;
}

function normalizeFold(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

const RELATION_WEIGHT: Record<MentionUserRelation, number> = {
  both: 0,
  following: 1,
  group: 2,
  other: 3,
};

export function rankMentionUserCandidates(
  candidates: readonly MentionUserCandidate[],
  followingIds: ReadonlySet<string>,
  groupMemberIds: ReadonlySet<string>,
  rawQuery: string,
): MentionUserSuggestion[] {
  const q = normalizeFold(rawQuery.replace(/^@+/, ''));

  const enriched: MentionUserSuggestion[] = candidates.map((candidate) => {
    const isFollowing = followingIds.has(candidate.id);
    const isGroup = groupMemberIds.has(candidate.id);
    const relation: MentionUserRelation =
      isFollowing && isGroup
        ? 'both'
        : isFollowing
          ? 'following'
          : isGroup
            ? 'group'
            : 'other';
    return { ...candidate, relation };
  });

  function matchScore(candidate: MentionUserSuggestion): number {
    if (!q) {
      return 0;
    }
    const username = normalizeFold(candidate.username);
    const displayName = normalizeFold(candidate.displayName);
    if (username === q) {
      return 0;
    }
    if (username.startsWith(q)) {
      return 1;
    }
    if (displayName.startsWith(q)) {
      return 2;
    }
    return 3;
  }

  enriched.sort((a, b) => {
    const aPriority = a.relation === 'other' ? 1 : 0;
    const bPriority = b.relation === 'other' ? 1 : 0;
    if (aPriority !== bPriority) {
      return aPriority - bPriority;
    }

    const relDiff = RELATION_WEIGHT[a.relation] - RELATION_WEIGHT[b.relation];
    if (relDiff !== 0) {
      return relDiff;
    }

    const matchDiff = matchScore(a) - matchScore(b);
    if (matchDiff !== 0) {
      return matchDiff;
    }

    return a.displayName.localeCompare(b.displayName, 'pt-BR', { sensitivity: 'base' });
  });

  return enriched;
}

export function mergeMentionAlbumSuggestions(
  localAlbums: readonly MentionAlbumSuggestion[],
  deezerAlbums: readonly MentionAlbumSuggestion[],
  limit = 10,
): MentionAlbumSuggestion[] {
  const seenDeezerIds = new Set<number>();
  const merged: MentionAlbumSuggestion[] = [];

  for (const item of localAlbums) {
    if (seenDeezerIds.has(item.deezerId)) {
      continue;
    }
    seenDeezerIds.add(item.deezerId);
    merged.push(item);
    if (merged.length >= limit) {
      return merged;
    }
  }

  for (const item of deezerAlbums) {
    if (seenDeezerIds.has(item.deezerId)) {
      continue;
    }
    seenDeezerIds.add(item.deezerId);
    merged.push(item);
    if (merged.length >= limit) {
      return merged;
    }
  }

  return merged;
}

export function canDeliverReviewMentionNotification(input: {
  authorId: string;
  mentionedUserId: string;
  isReviewVisibleToTarget: boolean;
  alreadyNotified: boolean;
}): boolean {
  if (!input.authorId || !input.mentionedUserId) {
    return false;
  }
  if (input.authorId === input.mentionedUserId) {
    return false;
  }
  if (input.alreadyNotified) {
    return false;
  }
  return input.isReviewVisibleToTarget;
}

export function diffMentionedUserIds(
  previousUserIds: readonly string[],
  nextUserIds: readonly string[],
  authorId: string,
): { toInsert: string[]; toDelete: string[] } {
  const prevSet = new Set(previousUserIds.filter((id) => id && id !== authorId));
  const nextSet = new Set(nextUserIds.filter((id) => id && id !== authorId));

  const toInsert: string[] = [];
  for (const id of nextSet) {
    if (!prevSet.has(id)) {
      toInsert.push(id);
    }
  }

  const toDelete: string[] = [];
  for (const id of prevSet) {
    if (!nextSet.has(id)) {
      toDelete.push(id);
    }
  }

  return { toInsert, toDelete };
}

export function isMissingRelationError(
  error: { code?: string | null; message?: string | null } | null | undefined,
): boolean {
  if (!error) {
    return false;
  }
  if (error.code === '42P01' || error.code === 'PGRST205') {
    return true;
  }
  return /does not exist|schema cache/i.test(error.message ?? '');
}

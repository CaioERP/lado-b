import Link from 'next/link';
import { Fragment } from 'react';
import { buildLoginHref } from '@/lib/auth/public-routes';
import {
  parseReviewMentions,
  type ResolvedReviewMentions,
  type ReviewMentionToken,
} from '@/lib/domain/mentions';

export interface ReviewMentionTextProps {
  text: string;
  /** Pre-resolved live user/album targets from `resolveReviewMentionsForBodies`. */
  resolved?: ResolvedReviewMentions;
  /** When rendering for a signed-out visitor on a public profile, wrap auth-only album links. */
  isVisitor?: boolean;
}

export interface ResolvedMentionLink {
  label: string;
  href: string | null;
  kind: 'user' | 'album';
}

/**
 * Pure helper resolving a single parsed mention token into a safe internal link (or plain text
 * fallback when the target user/album no longer exists).
 */
export function resolveMentionTokenLink(
  token: ReviewMentionToken,
  resolved?: ResolvedReviewMentions,
  isVisitor = false,
): ResolvedMentionLink {
  if (token.kind === 'user') {
    const user = resolved?.users[token.userId.toLowerCase()];
    if (!user) {
      return { label: token.label, href: null, kind: 'user' };
    }
    return {
      label: user.displayName,
      href: `/u/${encodeURIComponent(user.username)}`,
      kind: 'user',
    };
  }

  if (token.kind === 'album') {
    if (resolved) {
      const album = resolved.albums[token.albumId.toLowerCase()];
      if (!album) {
        return { label: token.label, href: null, kind: 'album' };
      }
      const rawHref = `/album/${album.id}`;
      return {
        label: album.title,
        href: isVisitor ? buildLoginHref(rawHref) : rawHref,
        kind: 'album',
      };
    }

    const rawHref = `/album/${token.albumId}`;
    return {
      label: token.label,
      href: isVisitor ? buildLoginHref(rawHref) : rawHref,
      kind: 'album',
    };
  }

  const imported = resolved?.deezerAlbums?.[token.deezerId];
  const rawHref = imported ? `/album/${imported.id}` : `/album/deezer/${token.deezerId}`;
  return {
    label: imported?.title ?? token.label,
    href: isVisitor ? buildLoginHref(rawHref) : rawHref,
    kind: 'album',
  };
}

/**
 * Safely renders review body text with interactive @pessoa and #disco links as pure React
 * elements (never `dangerouslySetInnerHTML`).
 *
 * Color roles per docs/DESIGN.md:
 * - #disco: Papel underlined (never Agulha)
 * - @pessoa: Contraponto (never Agulha)
 */
export function ReviewMentionText({
  text,
  resolved,
  isVisitor = false,
}: ReviewMentionTextProps) {
  const segments = parseReviewMentions(text);

  return (
    <>
      {segments.map((segment, index) => {
        if (segment.kind === 'text') {
          return <Fragment key={index}>{segment.text}</Fragment>;
        }

        const link = resolveMentionTokenLink(segment.token, resolved, isVisitor);
        if (!link.href) {
          return <span key={index}>{link.label}</span>;
        }

        if (link.kind === 'user') {
          return (
            <Link
              key={index}
              href={link.href}
              data-mention-kind="user"
              className="font-semibold text-contraponto underline-offset-4 transition-colors hover:underline"
            >
              {link.label}
            </Link>
          );
        }

        return (
          <Link
            key={index}
            href={link.href}
            data-mention-kind="album"
            className="font-semibold text-papel underline decoration-papel/50 underline-offset-4 transition-colors hover:decoration-papel"
          >
            {link.label}
          </Link>
        );
      })}
    </>
  );
}

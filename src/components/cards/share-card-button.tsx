'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { buildShareTextWithLink, resolveShareAppUrl } from '@/lib/domain/share';
import { useTranslations } from '@/lib/i18n/client';

interface ShareCardButtonProps {
  cardUrl: string;
  filename: string;
  shareTitle: string;
  shareText: string;
  label?: string;
  variant?: 'primary' | 'secondary' | 'ghost';
  /** Smaller text and padding on phones, for tight header rows. */
  compactOnMobile?: boolean;
}

export function ShareCardButton({
  cardUrl,
  filename,
  shareTitle,
  shareText,
  label,
  variant = 'secondary',
  compactOnMobile = false,
}: ShareCardButtonProps) {
  const t = useTranslations('cards');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const resolvedLabel = label ?? t('shareButtonDefault');

  async function handleShare() {
    setLoading(true);
    setStatus(null);
    setError(null);

    try {
      const response = await fetch(cardUrl, { credentials: 'same-origin' });
      if (!response.ok) {
        setError(t('shareGenerateError'));
        return;
      }

      // Every shared card carries a link to the app so whoever receives it can join.
      const textWithLink = buildShareTextWithLink(
        shareText,
        resolveShareAppUrl(process.env.NEXT_PUBLIC_SITE_URL, window.location.origin),
      );
      const blob = await response.blob();
      const file = new File([blob], filename, { type: 'image/png' });

      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        try {
          await navigator.share({
            files: [file],
            title: shareTitle,
            text: textWithLink,
          });
          setStatus(t('shareSharedStatus'));
          return;
        } catch (shareErr) {
          if (shareErr instanceof Error && shareErr.name === 'AbortError') {
            return;
          }
          // Fall through to direct download when Web Share fails.
        }
      }

      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      let linkCopied = false;
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(textWithLink);
          linkCopied = true;
        }
      } catch {
        // Clipboard may be blocked; the download still worked.
      }
      setStatus(linkCopied ? t('shareDownloadedLinkCopiedStatus') : t('shareDownloadedStatus'));
    } catch {
      setError(t('shareDownloadError'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="inline-flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant={variant}
        loading={loading}
        onClick={handleShare}
        className={compactOnMobile ? 'max-sm:px-3 max-sm:text-caption' : ''}
      >
        {resolvedLabel}
      </Button>
      {status ? (
        <span role="status" aria-live="polite" className="text-caption font-semibold text-agulha">
          {status}
        </span>
      ) : null}
      {error ? (
        <span role="alert" className="text-caption text-atrito">
          {error}
        </span>
      ) : null}
    </div>
  );
}

'use client';

import { useRouter } from 'next/navigation';
import { useState, useSyncExternalStore } from 'react';
import { useTranslations } from '@/lib/i18n/client';

function ShareIcon() {
  return (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 3v12M7 8l5-5 5 5M5 14v5h14v-5" />
    </svg>
  );
}

function ArrowLeftIcon() {
  return (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M19 12H5M11 6l-6 6 6 6" />
    </svg>
  );
}

const ROUND_BUTTON_CLASS =
  'inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-pill bg-vinil/70 text-papel backdrop-blur-sm transition-colors hover:bg-vinil/90';

const CONTROL_BUTTON_CLASS =
  'inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-control border border-linha bg-capa text-papel transition-colors hover:bg-linha active:bg-linha/80';

interface ShareProfileButtonProps {
  path: string;
  name: string;
  username: string;
  /** `round` floats over the banner on the phone; `control` sits with the buttons on desktop. */
  variant: 'round' | 'control';
  className?: string;
}

/** Web Share API; without it, copies the link and says "Link copiado". */
export function ShareProfileButton({
  path,
  name,
  username,
  variant,
  className = '',
}: ShareProfileButtonProps) {
  const t = useTranslations('profile');
  const [copied, setCopied] = useState(false);

  async function handleShare() {
    const url = new URL(path, window.location.origin).toString();
    const title = t('shareTitle', { name, username });

    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return;
        }
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // No clipboard access: nothing else to do.
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={handleShare}
        aria-label={t('actionShare')}
        className={[variant === 'round' ? ROUND_BUTTON_CLASS : CONTROL_BUTTON_CLASS, className]
          .filter(Boolean)
          .join(' ')}
      >
        <ShareIcon />
      </button>
      <span
        role="status"
        className={
          copied
            ? 'fixed inset-x-0 bottom-24 z-30 mx-auto w-fit rounded-pill border border-linha bg-capa px-4 py-2 text-caption font-semibold text-papel lg:bottom-8'
            : 'sr-only'
        }
      >
        {copied ? t('shareCopied') : ''}
      </span>
    </>
  );
}

const subscribeNever = () => () => {};

/** Round "Voltar" button over the banner, only when there is history to go back to. */
function BannerBackButton() {
  const router = useRouter();
  const t = useTranslations('profile');
  const canGoBack = useSyncExternalStore(
    subscribeNever,
    () => window.history.length > 1,
    () => false,
  );

  if (!canGoBack) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={() => router.back()}
      aria-label={t('bannerBack')}
      className={ROUND_BUTTON_CLASS}
    >
      <ArrowLeftIcon />
    </button>
  );
}

interface BannerOverlayActionsProps {
  path: string;
  name: string;
  username: string;
}

/** Phone only: the round buttons floating over the banner (Voltar, Compartilhar perfil). */
export function BannerOverlayActions({ path, name, username }: BannerOverlayActionsProps) {
  return (
    <div className="absolute inset-x-3 top-3 flex items-center justify-between lg:hidden">
      <BannerBackButton />
      <ShareProfileButton
        path={path}
        name={name}
        username={username}
        variant="round"
        className="ml-auto"
      />
    </div>
  );
}

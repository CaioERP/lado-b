import Link from 'next/link';
import { Cover } from '@/components/ui/cover';
import { buildLoginHref } from '@/lib/auth/public-routes';
import type { ProfileNowPlaying } from '@/lib/data/profile-page';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

interface NowPlayingCardProps {
  nowPlaying: ProfileNowPlaying;
  isVisitor: boolean;
  locale: Locale;
  className?: string;
}

/** "Ouvindo agora": small cover, "{disco}, de {artista}", linking to the album. */
export function NowPlayingCard({
  nowPlaying,
  isVisitor,
  locale,
  className = '',
}: NowPlayingCardProps) {
  const t = getTranslator(locale, 'profile');
  const href = isVisitor
    ? buildLoginHref(`/album/${nowPlaying.albumId}`)
    : `/album/${nowPlaying.albumId}`;
  const text = t('nowPlayingText', { title: nowPlaying.title, artist: nowPlaying.artist });

  return (
    <Link
      href={href}
      data-testid="now-playing"
      aria-label={t('nowPlayingAria', { title: nowPlaying.title, artist: nowPlaying.artist })}
      className={[
        'flex min-h-11 items-center gap-3 rounded-control bg-capa p-3 transition-colors hover:bg-linha/70',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <Cover
        src={nowPlaying.coverUrl}
        alt=""
        size="sm"
        seed={`${nowPlaying.artist}-${nowPlaying.title}`}
      />
      <div className="min-w-0 flex-1">
        <p className="text-[0.75rem] text-encarte">{t('nowPlayingLabel')}</p>
        <p className="truncate text-caption font-semibold text-papel">{text}</p>
      </div>
    </Link>
  );
}

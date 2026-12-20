import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentSession } from '@/lib/data/profiles';
import { getViewerListenQueue } from '@/lib/data/reviews';
import { AVATAR_COLORS, type AvatarColor } from '@/lib/design/tokens';
import {
  isBannerMode,
  isBannerPattern,
  isNowPlayingActive,
  DEFAULT_BANNER_MODE,
  DEFAULT_BANNER_PATTERN,
  resolveHiddenSections,
  resolveSectionOrder,
} from '@/lib/domain/profile-appearance';
import { formatDecimal } from '@/lib/domain/score';
import { TranslationsProvider } from '@/lib/i18n/provider';
import { getTranslations } from '@/lib/i18n/server';
import {
  PersonalizeForm,
  type AlbumOption,
  type PersonalizeInitialValues,
  type ReviewOption,
} from './personalize-form';

export const dynamic = 'force-dynamic';

/** How many of the owner's reviews the pickers can offer. */
const REVIEW_PICKER_LIMIT = 300;
const TOP_RATED_COUNT = 12;
const NOTE_ALBUM_COUNT = 20;
const PAGE_PATH = '/perfil/personalizar';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('profileLook');
  return { title: t('metadataTitle') };
}

function isAvatarColor(value: string | null): value is AvatarColor {
  return value !== null && (AVATAR_COLORS as readonly string[]).includes(value);
}

export default async function PersonalizeProfilePage() {
  const session = await getCurrentSession();
  if (!session) {
    redirect(`/login?next=${PAGE_PATH}`);
  }

  const profile = session.profile;
  const username = profile?.username?.trim() || null;
  if (!profile || !username) {
    redirect(`/bem-vindo?next=${PAGE_PATH}`);
  }

  const [reviewsResult, queueItems] = await Promise.all([
    session.supabase
      .from('reviews')
      .select(
        'id, album_id, score, created_at, album:albums!reviews_album_id_fkey(id, title, artist, cover_url)',
      )
      .eq('user_id', session.user.id)
      .order('created_at', { ascending: false })
      .limit(REVIEW_PICKER_LIMIT),
    getViewerListenQueue(session.supabase, session.user.id),
  ]);

  const reviews: ReviewOption[] = [];
  for (const row of reviewsResult.data ?? []) {
    if (!row.album) {
      continue;
    }
    reviews.push({
      id: row.id,
      albumId: row.album_id,
      title: row.album.title,
      artist: row.album.artist,
      coverUrl: row.album.cover_url,
      score: formatDecimal(Number(row.score)),
    });
  }

  // Same score order as the Top discos "auto" mode: best first, newest first on ties.
  const topRated = [...reviews]
    .map((review, index) => ({ review, index }))
    .sort((a, b) => Number(b.review.score) - Number(a.review.score) || a.index - b.index)
    .slice(0, TOP_RATED_COUNT)
    .map((entry) => entry.review);

  const queue: AlbumOption[] = queueItems.map((item) => ({
    id: item.album.id,
    title: item.album.title,
    artist: item.album.artist,
    coverUrl: item.album.coverUrl,
  }));
  const notes: AlbumOption[] = reviews.slice(0, NOTE_ALBUM_COUNT).map((review) => ({
    id: review.albumId,
    title: review.title,
    artist: review.artist,
    coverUrl: review.coverUrl,
  }));

  const nowPlayingActive =
    profile.now_playing_album_id !== null &&
    isNowPlayingActive(profile.now_playing_set_at, new Date());

  const initial: PersonalizeInitialValues = {
    bannerMode: isBannerMode(profile.banner_mode) ? profile.banner_mode : DEFAULT_BANNER_MODE,
    bannerColor: isAvatarColor(profile.banner_color) ? profile.banner_color : null,
    bannerPattern: isBannerPattern(profile.banner_pattern)
      ? profile.banner_pattern
      : DEFAULT_BANNER_PATTERN,
    bannerAlbumId: profile.banner_album_id,
    bannerPhotoPath: profile.banner_photo_path,
    pinnedReviewId: profile.pinned_review_id,
    nowPlayingAlbumId: nowPlayingActive ? profile.now_playing_album_id : null,
    sectionOrder: resolveSectionOrder(profile.section_order),
    hiddenSections: resolveHiddenSections(profile.hidden_sections),
  };

  return (
    <TranslationsProvider namespaces={['profileLook', 'profileEdit', 'profile']}>
      <PersonalizeForm
        userId={session.user.id}
        username={username}
        displayName={profile.display_name}
        avatarUrl={profile.avatar_url}
        avatarColor={profile.avatar_color}
        initial={initial}
        reviews={reviews}
        topRated={topRated}
        queue={queue}
        notes={notes}
      />
    </TranslationsProvider>
  );
}

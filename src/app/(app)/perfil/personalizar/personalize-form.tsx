'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState, useTransition, type ChangeEvent, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { saveProfileAppearanceAction } from '@/lib/actions/profile-appearance';
import { AVATAR_COLORS, type AvatarColor } from '@/lib/design/tokens';
import {
  BANNER_MODES,
  BANNER_PATTERNS,
  BANNER_PHOTO_ACCEPT,
  buildBannerPhotoPath,
  resolveBanner,
  validateBannerPhotoFile,
  type BannerMode,
  type BannerPattern,
  type ProfileSectionKey,
} from '@/lib/domain/profile-appearance';
import { useTranslations } from '@/lib/i18n/client';
import { resolveAvatarColor } from '@/lib/ui/avatar';
import { createClient } from '@/lib/supabase/client';
import { AlbumPicker, type PickerOption } from './album-picker';
import { ProfilePreview } from './profile-preview';
import { SectionOrderList } from './section-order-list';

export interface ReviewOption {
  id: string;
  albumId: string;
  title: string;
  artist: string;
  coverUrl: string | null;
  /** Already formatted ("9.0"). */
  score: string;
}

export interface AlbumOption {
  id: string;
  title: string;
  artist: string;
  coverUrl: string | null;
}

export interface PersonalizeInitialValues {
  bannerMode: BannerMode;
  bannerColor: AvatarColor | null;
  bannerPattern: BannerPattern;
  bannerAlbumId: string | null;
  bannerPhotoPath: string | null;
  pinnedReviewId: string | null;
  nowPlayingAlbumId: string | null;
  sectionOrder: ProfileSectionKey[];
  hiddenSections: ProfileSectionKey[];
}

interface PersonalizeFormProps {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  avatarColor: string | null;
  initial: PersonalizeInitialValues;
  /** Own reviews, newest first. */
  reviews: ReviewOption[];
  /** Own reviews, best scores first (for the banner cover list). */
  topRated: ReviewOption[];
  queue: AlbumOption[];
  notes: AlbumOption[];
}

type PhotoStatus = 'idle' | 'uploading' | 'ready';

function toPickerOption(option: {
  id: string;
  title: string;
  artist: string;
  coverUrl: string | null;
  score?: string;
}): PickerOption {
  return {
    id: option.id,
    title: option.title,
    artist: option.artist,
    coverUrl: option.coverUrl,
    score: option.score ?? null,
  };
}

export function PersonalizeForm({
  userId,
  username,
  displayName,
  avatarUrl,
  avatarColor,
  initial,
  reviews,
  topRated,
  queue,
  notes,
}: PersonalizeFormProps) {
  const router = useRouter();
  const t = useTranslations('profileLook');
  const tEdit = useTranslations('profileEdit');
  const tProfile = useTranslations('profile');
  const [isSaving, startSaving] = useTransition();

  const [bannerMode, setBannerMode] = useState<BannerMode>(initial.bannerMode);
  const [bannerColor, setBannerColor] = useState<AvatarColor | null>(initial.bannerColor);
  const [bannerPattern, setBannerPattern] = useState<BannerPattern>(initial.bannerPattern);
  const [bannerAlbumId, setBannerAlbumId] = useState<string | null>(initial.bannerAlbumId);
  const [photoPath, setPhotoPath] = useState<string | null>(initial.bannerPhotoPath);
  const [photoStatus, setPhotoStatus] = useState<PhotoStatus>(
    initial.bannerPhotoPath ? 'ready' : 'idle',
  );
  const [photoMessage, setPhotoMessage] = useState<{ kind: 'error' | 'info'; text: string } | null>(
    null,
  );
  const [pinnedReviewId, setPinnedReviewId] = useState<string | null>(initial.pinnedReviewId);
  const [nowPlayingAlbumId, setNowPlayingAlbumId] = useState<string | null>(
    initial.nowPlayingAlbumId,
  );
  const [order, setOrder] = useState<ProfileSectionKey[]>(initial.sectionOrder);
  const [hidden, setHidden] = useState<ProfileSectionKey[]>(initial.hiddenSections);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  /** Photos uploaded in this visit and not saved: removed again when replaced or abandoned. */
  const stagedPaths = useRef<Set<string>>(new Set());

  const sectionLabels: Record<ProfileSectionKey, string> = {
    review: tProfile('sectionReview'),
    top_discos: tProfile('sectionTopAlbums'),
    musicas: tProfile('sectionTracks'),
    notas: tProfile('sectionNotes'),
    numeros: tProfile('sectionNumbers'),
    generos: tProfile('sectionGenres'),
  };

  const colorLabels: Record<AvatarColor, string> = {
    '#B9A6FF': tEdit('colorPurple'),
    '#7FB8FF': tEdit('colorBlue'),
    '#F4A6C6': tEdit('colorPink'),
    '#FFB86B': tEdit('colorOrange'),
    '#FFE07A': tEdit('colorYellow'),
    '#7EE0B8': tEdit('colorMint'),
    '#9AD1D4': tEdit('colorTeal'),
    '#D7F75B': tEdit('colorLime'),
  };

  const modeLabels: Record<BannerMode, string> = {
    capa: t('bannerModeCover'),
    cor: t('bannerModeColor'),
    foto: t('bannerModePhoto'),
  };

  const effectiveColor = bannerColor ?? resolveAvatarColor(avatarColor, displayName);

  const coverOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: PickerOption[] = [];
    for (const review of [...topRated, ...reviews]) {
      if (seen.has(review.albumId)) {
        continue;
      }
      seen.add(review.albumId);
      list.push(toPickerOption({ ...review, id: review.albumId }));
    }
    return list;
  }, [reviews, topRated]);

  const pinnedOptions = useMemo(() => reviews.map((review) => toPickerOption(review)), [reviews]);
  const queueOptions = useMemo(() => queue.map((album) => toPickerOption(album)), [queue]);
  const noteOptions = useMemo(() => {
    const queued = new Set(queue.map((album) => album.id));
    return notes.filter((album) => !queued.has(album.id)).map((album) => toPickerOption(album));
  }, [notes, queue]);

  const photoUrl = useMemo(() => {
    if (!photoPath) {
      return null;
    }
    return createClient().storage.from('avatars').getPublicUrl(photoPath).data.publicUrl;
  }, [photoPath]);

  const selectedCoverUrl =
    coverOptions.find((option) => option.id === bannerAlbumId)?.coverUrl ?? null;

  const previewBanner = resolveBanner({
    mode: bannerMode,
    color: bannerColor,
    pattern: bannerPattern,
    avatarColor,
    seed: displayName,
    albumCoverUrl: selectedCoverUrl,
    photoUrl,
  });

  const pinnedTitle = pinnedReviewId
    ? (reviews.find((review) => review.id === pinnedReviewId)?.title ?? null)
    : null;
  const nowPlayingTitle = nowPlayingAlbumId
    ? ([...queue, ...notes].find((album) => album.id === nowPlayingAlbumId)?.title ?? null)
    : null;
  const visibleLabels = order
    .filter((key) => !hidden.includes(key))
    .map((key) => sectionLabels[key]);

  async function removeStaged(path: string | null) {
    if (!path || !stagedPaths.current.has(path)) {
      return;
    }
    stagedPaths.current.delete(path);
    try {
      await createClient().storage.from('avatars').remove([path]);
    } catch {
      // Best effort: the next save also clears stray banner files.
    }
  }

  async function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }

    const checked = validateBannerPhotoFile(file);
    if (!checked.ok) {
      setPhotoMessage({
        kind: 'error',
        text:
          checked.error === 'size'
            ? t('photoErrSize')
            : checked.error === 'empty'
              ? t('photoErrEmpty')
              : t('photoErrType'),
      });
      return;
    }

    setPhotoMessage({ kind: 'info', text: t('photoUploading') });
    setPhotoStatus('uploading');
    const nextPath = buildBannerPhotoPath(userId, checked.extension, Date.now());

    try {
      const { error: uploadError } = await createClient()
        .storage.from('avatars')
        .upload(nextPath, file, {
          contentType: file.type,
          cacheControl: '31536000',
          upsert: false,
        });
      if (uploadError) {
        setPhotoStatus(photoPath ? 'ready' : 'idle');
        setPhotoMessage({ kind: 'error', text: t('photoErrUpload') });
        return;
      }
    } catch {
      setPhotoStatus(photoPath ? 'ready' : 'idle');
      setPhotoMessage({ kind: 'error', text: t('photoErrUpload') });
      return;
    }

    stagedPaths.current.add(nextPath);
    const previous = photoPath;
    setPhotoPath(nextPath);
    setPhotoStatus('ready');
    setPhotoMessage({ kind: 'info', text: t('photoReady') });
    await removeStaged(previous);
  }

  function handlePhotoRemove() {
    const previous = photoPath;
    setPhotoPath(null);
    setPhotoStatus('idle');
    setPhotoMessage(null);
    void removeStaged(previous);
  }

  function handleBack() {
    for (const path of [...stagedPaths.current]) {
      void removeStaged(path);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving || photoStatus === 'uploading') {
      return;
    }
    setError(null);

    if (bannerMode === 'capa' && !bannerAlbumId) {
      setError(t('errBannerAlbumRequired'));
      return;
    }
    if (bannerMode === 'foto' && !photoPath) {
      setError(t('photoErrNeeded'));
      return;
    }

    startSaving(async () => {
      const result = await saveProfileAppearanceAction({
        bannerMode,
        bannerColor,
        bannerPattern,
        bannerAlbumId,
        bannerPhotoPath: photoPath,
        pinnedReviewId,
        nowPlayingAlbumId,
        sectionOrder: order,
        hiddenSections: hidden,
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      stagedPaths.current.clear();
      router.push(`/u/${result.username ?? username}`);
      router.refresh();
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      aria-label={t('formAria')}
      data-testid="personalize-form"
      className="space-y-8"
      noValidate
    >
      <header className="space-y-2">
        <Link
          href={`/u/${username}`}
          onClick={handleBack}
          className="inline-flex min-h-11 items-center gap-1.5 text-caption text-encarte transition-colors hover:text-papel"
        >
          <span aria-hidden="true">←</span>
          <span>{t('back')}</span>
        </Link>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="display-condensed text-headline text-papel">{t('heading')}</h1>
          <Button
            type="submit"
            variant="primary"
            loading={isSaving}
            disabled={photoStatus === 'uploading'}
            data-testid="personalize-save"
          >
            {isSaving ? t('saving') : t('save')}
          </Button>
        </div>

        {error ? (
          <p role="alert" data-testid="personalize-error" className="text-caption text-atrito">
            {error}
          </p>
        ) : null}
      </header>

      <ProfilePreview
        banner={previewBanner}
        displayName={displayName}
        username={username}
        avatarUrl={avatarUrl}
        avatarColor={avatarColor}
        pinnedLine={pinnedTitle ? t('previewPinned', { title: pinnedTitle }) : null}
        nowPlayingLine={nowPlayingTitle ? t('previewNowPlaying', { title: nowPlayingTitle }) : null}
        sectionLabels={visibleLabels}
      />

      <section
        aria-labelledby="look-banner-heading"
        className="space-y-5 border-t border-linha pt-6"
      >
        <h2 id="look-banner-heading" className="text-sub font-semibold text-papel">
          {t('bannerHeading')}
        </h2>

        <fieldset className="space-y-2.5">
          <legend className="text-body font-semibold text-papel">{t('bannerModeLegend')}</legend>
          <div
            role="radiogroup"
            aria-label={t('bannerModeLegend')}
            className="flex flex-wrap gap-2"
          >
            {BANNER_MODES.map((mode) => {
              const selected = bannerMode === mode;
              return (
                <label
                  key={mode}
                  className={[
                    'relative inline-flex min-h-11 cursor-pointer items-center rounded-pill border px-4 text-body font-semibold transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-papel',
                    selected
                      ? 'border-papel bg-capa text-papel'
                      : 'border-linha text-encarte hover:text-papel',
                  ].join(' ')}
                >
                  <input
                    type="radio"
                    name="banner-mode"
                    value={mode}
                    checked={selected}
                    onChange={() => setBannerMode(mode)}
                    data-testid={`banner-mode-${mode}`}
                    className="sr-only"
                  />
                  {modeLabels[mode]}
                </label>
              );
            })}
          </div>
        </fieldset>

        {bannerMode === 'capa' ? (
          <AlbumPicker
            name="banner-album"
            legend={t('coverLegend')}
            hint={t('coverTopRated')}
            options={coverOptions}
            value={bannerAlbumId}
            onChange={setBannerAlbumId}
            searchLabel={t('coverSearchLabel')}
            searchPlaceholder={t('coverSearchPlaceholder')}
            searchNone={t('coverSearchNone')}
            emptyText={t('coverEmpty')}
          />
        ) : null}

        {bannerMode === 'cor' ? (
          <>
            <fieldset className="space-y-2.5">
              <legend className="text-body font-semibold text-papel">{t('colorLegend')}</legend>
              <div className="flex flex-wrap gap-2">
                {AVATAR_COLORS.map((color) => {
                  const selected = effectiveColor === color;
                  return (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setBannerColor(color)}
                      aria-label={tEdit('avatarColorAria', { color: colorLabels[color] })}
                      aria-pressed={selected}
                      data-testid={`banner-color-${color.slice(1).toLowerCase()}`}
                      className={[
                        'inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-pill border transition-colors',
                        selected
                          ? 'border-papel bg-vinil'
                          : 'border-transparent hover:border-linha',
                      ].join(' ')}
                    >
                      <span
                        className="h-7 w-7 rounded-pill"
                        style={{ backgroundColor: color }}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <fieldset className="space-y-2.5">
              <legend className="text-body font-semibold text-papel">{t('patternLegend')}</legend>
              <div
                role="radiogroup"
                aria-label={t('patternLegend')}
                className="flex flex-wrap gap-2"
              >
                {BANNER_PATTERNS.map((pattern) => {
                  const selected = bannerPattern === pattern;
                  return (
                    <label
                      key={pattern}
                      className={[
                        'relative inline-flex min-h-11 cursor-pointer items-center rounded-pill border px-4 text-body font-semibold transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-papel',
                        selected
                          ? 'border-papel bg-capa text-papel'
                          : 'border-linha text-encarte hover:text-papel',
                      ].join(' ')}
                    >
                      <input
                        type="radio"
                        name="banner-pattern"
                        value={pattern}
                        checked={selected}
                        onChange={() => setBannerPattern(pattern)}
                        data-testid={`banner-pattern-${pattern}`}
                        className="sr-only"
                      />
                      {pattern === 'liso' ? t('patternSolid') : t('patternGrooves')}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </>
        ) : null}

        {bannerMode === 'foto' ? (
          <fieldset className="space-y-2.5">
            <legend className="text-body font-semibold text-papel">{t('photoLegend')}</legend>
            <p className="text-caption text-encarte">{t('photoHint')}</p>
            <input
              ref={fileInputRef}
              type="file"
              accept={BANNER_PHOTO_ACCEPT}
              onChange={handlePhotoChange}
              aria-label={t('photoInputAria')}
              data-testid="banner-photo-input"
              className="sr-only"
              tabIndex={-1}
            />
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={photoStatus === 'uploading'}
                onClick={() => fileInputRef.current?.click()}
              >
                {photoPath ? t('photoChange') : t('photoChoose')}
              </Button>
              {photoPath ? (
                <Button type="button" variant="ghost" onClick={handlePhotoRemove}>
                  {t('photoRemove')}
                </Button>
              ) : null}
            </div>
            {photoMessage ? (
              <p
                role={photoMessage.kind === 'error' ? 'alert' : 'status'}
                className={[
                  'text-caption',
                  photoMessage.kind === 'error' ? 'text-atrito' : 'text-encarte',
                ].join(' ')}
              >
                {photoMessage.text}
              </p>
            ) : null}
          </fieldset>
        ) : null}
      </section>

      <section
        aria-labelledby="look-highlights-heading"
        className="space-y-6 border-t border-linha pt-6"
      >
        <h2 id="look-highlights-heading" className="text-sub font-semibold text-papel">
          {t('highlightsHeading')}
        </h2>

        <AlbumPicker
          name="pinned-review"
          legend={t('pinnedLegend')}
          hint={t('pinnedHint')}
          options={pinnedOptions}
          value={pinnedReviewId}
          onChange={setPinnedReviewId}
          noneLabel={t('pinnedNone')}
          searchLabel={t('pinnedSearchLabel')}
          searchPlaceholder={t('coverSearchPlaceholder')}
          searchNone={t('coverSearchNone')}
          emptyText={t('pinnedEmpty')}
        />

        <div className="space-y-4">
          <div className="space-y-1">
            <h3 className="text-body font-semibold text-papel">{t('nowPlayingLegend')}</h3>
            <p className="text-caption text-encarte">{t('nowPlayingHint')}</p>
          </div>

          <AlbumPicker
            name="now-playing-queue"
            legend={t('nowPlayingFromQueue')}
            options={queueOptions}
            value={nowPlayingAlbumId}
            onChange={setNowPlayingAlbumId}
            noneLabel={t('nowPlayingNone')}
            initialCount={8}
            emptyText={t('nowPlayingEmpty')}
          />

          {noteOptions.length > 0 ? (
            <AlbumPicker
              name="now-playing-notes"
              legend={t('nowPlayingFromNotes')}
              options={noteOptions}
              value={nowPlayingAlbumId}
              onChange={setNowPlayingAlbumId}
              initialCount={8}
              emptyText={t('nowPlayingEmpty')}
            />
          ) : null}
        </div>
      </section>

      <section
        aria-labelledby="look-sections-heading"
        className="space-y-3 border-t border-linha pt-6"
      >
        <div className="space-y-1">
          <h2 id="look-sections-heading" className="text-sub font-semibold text-papel">
            {t('sectionsHeading')}
          </h2>
          <p className="text-caption text-encarte">{t('sectionsHint')}</p>
        </div>

        <SectionOrderList
          order={order}
          hidden={hidden}
          labels={sectionLabels}
          onChange={(next) => {
            setOrder(next.order);
            setHidden(next.hidden);
          }}
        />
      </section>
    </form>
  );
}

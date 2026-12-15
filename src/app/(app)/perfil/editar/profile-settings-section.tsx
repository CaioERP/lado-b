'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Surface } from '@/components/ui/surface';
import { setLocaleAction } from '@/lib/actions/locale';
import { updateProfileVisibilityAction, updateTopAlbumsModeAction } from '@/lib/actions/profile';
import type { TopAlbumsMode } from '@/lib/domain/top-albums';
import { useLocale, useTranslations } from '@/lib/i18n/client';
import type { Locale } from '@/lib/i18n/config';

interface ProfileSettingsSectionProps {
  username: string;
  initialTopAlbumsMode: TopAlbumsMode;
  initialIsPublic: boolean;
  manualTopAlbumsCount: number;
}

interface FeedbackMessage {
  kind: 'error' | 'success';
  message: string;
}

export function ProfileSettingsSection({
  username,
  initialTopAlbumsMode,
  initialIsPublic,
  manualTopAlbumsCount,
}: ProfileSettingsSectionProps) {
  const router = useRouter();
  const activeLocale = useLocale();
  const t = useTranslations('profileEdit');
  const tCommon = useTranslations('common');

  const [selectedLocale, setSelectedLocale] = useState<Locale>(activeLocale);
  const [localeFeedback, setLocaleFeedback] = useState<FeedbackMessage | null>(null);
  const [localePending, startLocaleTransition] = useTransition();

  const [topAlbumsMode, setTopAlbumsMode] = useState<TopAlbumsMode>(initialTopAlbumsMode);
  const [modeFeedback, setModeFeedback] = useState<FeedbackMessage | null>(null);
  const [modePending, startModeTransition] = useTransition();

  const [isPublic, setIsPublic] = useState<boolean>(initialIsPublic);
  const [visibilityFeedback, setVisibilityFeedback] = useState<FeedbackMessage | null>(null);
  const [visibilityPending, startVisibilityTransition] = useTransition();

  function handleLocaleChange(nextLocale: Locale) {
    if (nextLocale === selectedLocale || localePending) {
      return;
    }

    const previousLocale = selectedLocale;
    setSelectedLocale(nextLocale);
    setLocaleFeedback(null);

    startLocaleTransition(async () => {
      try {
        const result = await setLocaleAction(nextLocale);
        if (!result.ok) {
          setSelectedLocale(previousLocale);
          setLocaleFeedback({ kind: 'error', message: result.error });
          return;
        }

        setSelectedLocale(result.locale);
        setLocaleFeedback({
          kind: 'success',
          message: result.locale === 'en' ? t('languageSavedEn') : t('languageSavedPt'),
        });
        router.refresh();
      } catch {
        setSelectedLocale(previousLocale);
        setLocaleFeedback({
          kind: 'error',
          message: t('languageSaveError'),
        });
      }
    });
  }

  function handleTopAlbumsModeChange(nextMode: TopAlbumsMode) {
    if (nextMode === topAlbumsMode || modePending) {
      return;
    }

    const previousMode = topAlbumsMode;
    setTopAlbumsMode(nextMode);
    setModeFeedback(null);

    startModeTransition(async () => {
      try {
        const result = await updateTopAlbumsModeAction(nextMode);
        if (!result.ok) {
          setTopAlbumsMode(previousMode);
          setModeFeedback({ kind: 'error', message: result.error });
          return;
        }

        setTopAlbumsMode(result.mode);
        setModeFeedback({
          kind: 'success',
          message: result.mode === 'auto' ? t('top4SavedAuto') : t('top4SavedManual'),
        });
      } catch {
        setTopAlbumsMode(previousMode);
        setModeFeedback({
          kind: 'error',
          message: t('top4SaveError'),
        });
      }
    });
  }

  function handleVisibilityChange(nextIsPublic: boolean) {
    if (visibilityPending) {
      return;
    }

    const previousIsPublic = isPublic;
    setIsPublic(nextIsPublic);
    setVisibilityFeedback(null);

    startVisibilityTransition(async () => {
      try {
        const result = await updateProfileVisibilityAction(nextIsPublic);
        if (!result.ok) {
          setIsPublic(previousIsPublic);
          setVisibilityFeedback({ kind: 'error', message: result.error });
          return;
        }

        setIsPublic(result.isPublic);
        setVisibilityFeedback({
          kind: 'success',
          message: result.isPublic ? t('publicProfileSavedPublic') : t('publicProfileSavedPrivate'),
        });
      } catch {
        setIsPublic(previousIsPublic);
        setVisibilityFeedback({
          kind: 'error',
          message: t('publicProfileSaveError'),
        });
      }
    });
  }

  return (
    <Surface as="section" padding="lg" className="space-y-8">
      {/* Language preference (segmented: Português | English) */}
      <fieldset id="idioma" className="scroll-mt-20 space-y-3">
        <legend className="text-sub font-semibold text-papel">{t('languageLegend')}</legend>
        <p className="max-w-[58ch] text-caption text-encarte">{t('languageHint')}</p>

        <div
          role="group"
          aria-label={t('languageLegend')}
          data-testid="language-switcher-segmented"
          className="grid max-w-xs grid-cols-2 gap-1 rounded-control border border-linha bg-vinil p-1"
        >
          {(
            [
              { value: 'pt-BR', label: tCommon('languagePortuguese') },
              { value: 'en', label: tCommon('languageEnglish') },
            ] as const
          ).map((option) => {
            const active = selectedLocale === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                disabled={localePending}
                onClick={() => handleLocaleChange(option.value)}
                data-locale-option={option.value}
                className={[
                  'inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[7px] border px-3 text-body font-semibold transition-colors disabled:cursor-wait disabled:opacity-60',
                  active
                    ? 'border-borda-controle bg-capa text-papel'
                    : 'border-transparent text-encarte hover:text-papel',
                ].join(' ')}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        {localeFeedback ? (
          <p
            role={localeFeedback.kind === 'error' ? 'alert' : 'status'}
            className={[
              'text-caption',
              localeFeedback.kind === 'error' ? 'text-atrito' : 'text-papel',
            ].join(' ')}
          >
            {localeFeedback.message}
          </p>
        ) : null}
      </fieldset>

      {/* Top 4 display mode */}
      <fieldset id="top-albums-mode" className="scroll-mt-20 space-y-3 border-t border-linha pt-6">
        <legend className="text-sub font-semibold text-papel">{t('top4Legend')}</legend>

        <div className="space-y-2.5">
          {/* Option 1: auto */}
          <div
            className={[
              'relative flex min-h-11 items-start gap-3 rounded-control border bg-vinil p-3.5 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-agulha',
              topAlbumsMode === 'auto'
                ? 'border-agulha/70'
                : 'border-borda-controle hover:border-encarte',
              modePending ? 'opacity-70' : '',
            ].join(' ')}
          >
            <input
              id="top-albums-mode-auto"
              type="radio"
              name="top_albums_mode"
              value="auto"
              checked={topAlbumsMode === 'auto'}
              disabled={modePending}
              onChange={() => handleTopAlbumsModeChange('auto')}
              aria-describedby="top-albums-mode-auto-hint"
              className="relative z-10 mt-1 h-4 w-4 shrink-0 cursor-pointer accent-agulha focus:outline-none disabled:cursor-not-allowed"
            />
            <div className="min-w-0 flex-1">
              <label
                htmlFor="top-albums-mode-auto"
                className="block cursor-pointer text-body font-semibold text-papel after:absolute after:inset-0"
              >
                {t('top4AutoLabel')}
              </label>
              <p id="top-albums-mode-auto-hint" className="mt-0.5 text-caption text-encarte">
                {t('top4AutoHint')}
              </p>
            </div>
          </div>

          {/* Option 2: manual */}
          <div
            className={[
              'relative flex min-h-11 items-start gap-3 rounded-control border bg-vinil p-3.5 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-agulha',
              topAlbumsMode === 'manual'
                ? 'border-agulha/70'
                : 'border-borda-controle hover:border-encarte',
              modePending ? 'opacity-70' : '',
            ].join(' ')}
          >
            <input
              id="top-albums-mode-manual"
              type="radio"
              name="top_albums_mode"
              value="manual"
              checked={topAlbumsMode === 'manual'}
              disabled={modePending}
              onChange={() => handleTopAlbumsModeChange('manual')}
              aria-describedby="top-albums-mode-manual-hint"
              className="relative z-10 mt-1 h-4 w-4 shrink-0 cursor-pointer accent-agulha focus:outline-none disabled:cursor-not-allowed"
            />
            <div className="min-w-0 flex-1">
              <label
                htmlFor="top-albums-mode-manual"
                className="block cursor-pointer text-body font-semibold text-papel after:absolute after:inset-0"
              >
                {t('top4ManualLabel')}
              </label>
              <p id="top-albums-mode-manual-hint" className="mt-0.5 text-caption text-encarte">
                {manualTopAlbumsCount > 0
                  ? t('top4ManualHintCount', { count: manualTopAlbumsCount })
                  : t('top4ManualHintEmpty')}
              </p>
            </div>
          </div>
        </div>

        {topAlbumsMode === 'manual' && manualTopAlbumsCount === 0 ? (
          <p className="text-caption text-encarte">
            {t('top4ManualEmptyPrefix')}{' '}
            <Link
              href={`/u/${username}`}
              className="font-semibold text-papel underline decoration-linha underline-offset-4 transition-colors hover:text-agulha hover:decoration-agulha"
            >
              {t('top4ManualEmptyLink')}
            </Link>{' '}
            {t('top4ManualEmptySuffix')}
          </p>
        ) : null}

        {modeFeedback ? (
          <p
            role={modeFeedback.kind === 'error' ? 'alert' : 'status'}
            className={[
              'text-caption',
              modeFeedback.kind === 'error' ? 'text-atrito' : 'text-papel',
            ].join(' ')}
          >
            {modeFeedback.message}
          </p>
        ) : null}
      </fieldset>

      {/* Public profile toggle */}
      <div className="space-y-3 border-t border-linha pt-6">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <label
              id="profile-is-public-label"
              htmlFor="profile-is-public"
              className="block cursor-pointer text-body font-semibold text-papel"
            >
              {t('publicProfileLabel')}
            </label>
            <p id="profile-is-public-hint" className="max-w-[58ch] text-caption text-encarte">
              {t('publicProfileHint')}
            </p>
          </div>

          <div className="relative inline-flex min-h-11 min-w-12 shrink-0 items-center justify-end">
            <input
              id="profile-is-public"
              type="checkbox"
              role="switch"
              checked={isPublic}
              disabled={visibilityPending}
              onChange={(event) => handleVisibilityChange(event.target.checked)}
              aria-labelledby="profile-is-public-label"
              aria-describedby="profile-is-public-hint"
              className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
            />
            <span
              aria-hidden="true"
              className={[
                'pointer-events-none inline-flex h-7 w-12 items-center rounded-pill border transition-colors motion-reduce:transition-none peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-agulha peer-disabled:opacity-50',
                isPublic ? 'border-agulha bg-agulha' : 'border-borda-controle bg-vinil',
              ].join(' ')}
            >
              <span
                className={[
                  'inline-block h-5 w-5 rounded-pill transition-transform motion-reduce:transition-none',
                  isPublic ? 'translate-x-6 bg-vinil' : 'translate-x-1 bg-encarte',
                ].join(' ')}
              />
            </span>
          </div>
        </div>

        {visibilityFeedback ? (
          <p
            role={visibilityFeedback.kind === 'error' ? 'alert' : 'status'}
            className={[
              'text-caption',
              visibilityFeedback.kind === 'error' ? 'text-atrito' : 'text-papel',
            ].join(' ')}
          >
            {visibilityFeedback.message}
          </p>
        ) : null}
      </div>
    </Surface>
  );
}

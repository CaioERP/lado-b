'use client';

import { ProfileBanner } from '@/components/profile/profile-banner';
import { Avatar } from '@/components/ui/avatar';
import type { ResolvedBanner } from '@/lib/domain/profile-appearance';
import { useTranslations } from '@/lib/i18n/client';

interface ProfilePreviewProps {
  banner: ResolvedBanner;
  displayName: string;
  username: string;
  avatarUrl: string | null;
  avatarColor: string | null;
  pinnedLine: string | null;
  nowPlayingLine: string | null;
  /** Labels of the sections that are on, in order. */
  sectionLabels: readonly string[];
}

/** A small, static model of the profile that follows the form while the owner edits it. */
export function ProfilePreview({
  banner,
  displayName,
  username,
  avatarUrl,
  avatarColor,
  pinnedLine,
  nowPlayingLine,
  sectionLabels,
}: ProfilePreviewProps) {
  const t = useTranslations('profileLook');

  return (
    <section
      aria-labelledby="look-preview-heading"
      data-testid="look-preview"
      className="space-y-3 rounded-control border border-linha p-3"
    >
      <div>
        <h2 id="look-preview-heading" className="text-body font-semibold text-papel">
          {t('previewHeading')}
        </h2>
        <p className="text-caption text-encarte">{t('previewHint')}</p>
      </div>

      <div className="overflow-hidden rounded-control bg-vinil">
        <ProfileBanner banner={banner} className="relative h-24 overflow-hidden" />
        <div className="-mt-7 flex items-end gap-3 px-3 pb-3">
          <Avatar
            name={displayName}
            src={avatarUrl}
            color={avatarColor}
            size="lg"
            className="relative shrink-0 border-4 border-vinil"
          />
          <div className="relative min-w-0 pb-1">
            <p className="display-condensed truncate text-title text-papel">{displayName}</p>
            <p className="truncate text-caption text-encarte">@{username}</p>
          </div>
        </div>

        <div className="space-y-2 px-3 pb-3">
          {nowPlayingLine ? (
            <p className="truncate rounded-control bg-capa px-3 py-2 text-caption text-papel">
              {nowPlayingLine}
            </p>
          ) : null}
          {pinnedLine ? <p className="truncate text-caption text-encarte">{pinnedLine}</p> : null}

          {sectionLabels.length > 0 ? (
            <ol aria-label={t('previewSectionsAria')} className="flex flex-wrap gap-1.5">
              {sectionLabels.map((label) => (
                <li
                  key={label}
                  className="rounded-pill border border-linha px-2.5 py-1 text-[0.75rem] text-encarte"
                >
                  {label}
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-caption text-encarte">{t('previewNoSections')}</p>
          )}
        </div>
      </div>
    </section>
  );
}

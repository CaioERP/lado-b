'use client';

import { useState, type ReactNode } from 'react';
import { bannerColorStyle, type ResolvedBanner } from '@/lib/domain/profile-appearance';

interface ProfileBannerProps {
  banner: ResolvedBanner;
  /** Height and corners come from the caller (taller with 12px corners on desktop). */
  className?: string;
  children?: ReactNode;
}

/**
 * The profile banner: a color (flat or with vinyl grooves), a zoomed album cover or an uploaded
 * photo. It is decorative (`alt=""`; the name comes right below). An image that fails to load
 * falls back to the color banner.
 */
export function ProfileBanner({ banner, className = '', children }: ProfileBannerProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  const imageUrl =
    banner.kind === 'capa' ? banner.coverUrl : banner.kind === 'foto' ? banner.url : null;
  const colors = banner.kind === 'cor' ? banner : banner.fallback;
  const showImage = imageUrl !== null && failedUrl !== imageUrl;

  return (
    <div
      data-testid="profile-banner"
      data-banner-kind={showImage ? banner.kind : 'cor'}
      data-banner-color={colors.color}
      data-banner-pattern={colors.pattern}
      className={['relative overflow-hidden', className].filter(Boolean).join(' ')}
      style={bannerColorStyle(colors.color, colors.pattern)}
    >
      {showImage ? (
        <img
          src={imageUrl}
          alt=""
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover"
          onError={() => setFailedUrl(imageUrl)}
        />
      ) : null}
      {showImage && banner.kind === 'capa' ? (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-vinil/85 via-vinil/20 to-transparent"
        />
      ) : null}
      {children}
    </div>
  );
}

'use client';

import { Avatar } from '@/components/ui/avatar';
import type { TourStepId } from '@/lib/domain/tour';
import { useTranslations } from '@/lib/i18n/client';

function RateAlbumIllustration() {
  return (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-cover border border-linha bg-capa">
            <svg viewBox="0 0 48 48" className="h-full w-full" fill="none">
              <rect width="48" height="48" fill="#1A1A18" />
              <circle cx="24" cy="24" r="17" stroke="#2A2A26" strokeWidth="2" />
              <circle cx="24" cy="24" r="11" stroke="#6D6B64" strokeWidth="1.2" />
              <circle cx="24" cy="24" r="5" fill="#D7F75B" />
              <circle cx="24" cy="24" r="1.5" fill="#0F0F0E" />
            </svg>
          </div>
          <div className="min-w-0">
            <p className="display-condensed truncate text-sub text-papel">Clube da Esquina</p>
            <p className="truncate text-caption text-encarte">Milton &amp; Lô · 1972</p>
          </div>
        </div>

        <span className="display-condensed shrink-0 rounded-control border border-agulha/40 bg-capa px-2.5 py-1 text-title text-agulha">
          8.5
        </span>
      </div>

      {/* Half-point rating bar */}
      <div className="space-y-1.5">
        <div className="relative h-2 w-full rounded-pill bg-linha">
          <div className="h-full w-[85%] rounded-pill bg-agulha" />
          <span className="absolute left-[85%] top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-pill border-2 border-vinil bg-agulha" />
        </div>
        <div className="flex items-center justify-between text-[0.75rem] tabular-nums text-encarte">
          <span>0</span>
          <span>5.0</span>
          <span>10</span>
        </div>
      </div>

      {/* Favorite track & per-track rating */}
      <div className="divide-y divide-linha border-t border-linha pt-1">
        <div className="flex items-center justify-between gap-2 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="text-caption text-agulha">★</span>
            <span className="truncate text-caption font-semibold text-papel">
              Tudo Que Você Podia Ser
            </span>
          </div>
          <span className="display-condensed shrink-0 text-body text-agulha">9.5</span>
        </div>
        <div className="flex items-center justify-between gap-2 pt-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="text-caption tabular-nums text-encarte">02</span>
            <span className="truncate text-caption text-encarte">Cais</span>
          </div>
          <span className="display-condensed shrink-0 text-body text-papel">9.0</span>
        </div>
      </div>
    </div>
  );
}

function GroupsRoundIllustration() {
  const t = useTranslations('tour');
  const members = [
    { name: 'Nina', color: '#D7F75B', picker: true },
    { name: 'Léo', color: '#B9A6FF', picker: false },
    { name: 'Caio', color: '#7EE0B8', picker: false },
    { name: 'Maya', color: '#FFB86B', picker: false },
  ] as const;

  return (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="display-condensed truncate text-sub text-papel">
            {t('illustrationGroupName')}
          </p>
          <p className="text-caption text-encarte">{t('illustrationRoundMeta')}</p>
        </div>
        <span className="shrink-0 rounded-pill border border-linha bg-capa px-2.5 py-0.5 text-caption text-encarte">
          {t('illustrationInviteBadge')}
        </span>
      </div>

      <div className="flex items-center gap-2.5">
        {members.map((member) => (
          <div key={member.name} className="flex flex-col items-center gap-1">
            <div
              className={[
                'rounded-pill p-0.5',
                member.picker ? 'ring-2 ring-agulha' : 'ring-1 ring-linha',
              ].join(' ')}
            >
              <Avatar name={member.name} color={member.color} size="md" decorative />
            </div>
            <span
              className={[
                'text-[0.75rem]',
                member.picker ? 'font-semibold text-agulha' : 'text-encarte',
              ].join(' ')}
            >
              {member.name}
            </span>
          </div>
        ))}
      </div>

      <div className="space-y-1.5 border-t border-linha pt-3">
        <div className="flex items-center justify-between text-caption">
          <span className="text-encarte">{t('illustrationProgressLabel')}</span>
          <span className="font-semibold tabular-nums text-papel">
            {t('illustrationProgressCount')}
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-pill bg-linha">
          <div className="h-full w-3/4 rounded-pill bg-contraponto" />
        </div>
      </div>
    </div>
  );
}

function BlindRevealIllustration() {
  const t = useTranslations('tour');

  return (
    <div className="space-y-3.5">
      <div className="grid grid-cols-3 gap-2.5">
        {/* Viewer's published score */}
        <div className="flex flex-col items-center justify-between gap-2 rounded-control border border-agulha/40 bg-capa px-2 py-3 text-center">
          <Avatar name="Nina" color="#D7F75B" size="sm" decorative />
          <span className="display-condensed text-title text-agulha">8.5</span>
          <span className="text-[0.75rem] font-semibold text-papel">{t('illustrationYou')}</span>
        </div>

        {/* Hidden blind card 1 */}
        <div className="flex flex-col items-center justify-between gap-2 rounded-control border border-linha bg-capa px-2 py-3 text-center">
          <Avatar name="Léo" color="#B9A6FF" size="sm" decorative />
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-pill border border-borda-controle bg-vinil text-caption font-semibold text-encarte">
            ?
          </span>
          <span className="text-[0.75rem] text-encarte">{t('illustrationHidden')}</span>
        </div>

        {/* Hidden blind card 2 */}
        <div className="flex flex-col items-center justify-between gap-2 rounded-control border border-linha bg-capa px-2 py-3 text-center">
          <Avatar name="Caio" color="#7EE0B8" size="sm" decorative />
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-pill border border-borda-controle bg-vinil text-caption font-semibold text-encarte">
            ?
          </span>
          <span className="text-[0.75rem] text-encarte">{t('illustrationHidden')}</span>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-linha pt-3 text-caption">
        <span className="text-encarte">{t('illustrationBlindOpen')}</span>
        <span className="font-semibold text-contraponto">{t('illustrationJointReveal')}</span>
      </div>
    </div>
  );
}

function MatchDiscoverIllustration() {
  const t = useTranslations('tour');

  return (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Avatar name="Nina" color="#D7F75B" size="md" decorative />
          <Avatar name="Léo" color="#B9A6FF" size="md" decorative />
          <div className="min-w-0 pl-1">
            <p className="text-caption font-semibold text-papel">{t('illustrationYouAndLeo')}</p>
            <p className="text-[0.75rem] text-encarte">{t('illustrationTasteMatch')}</p>
          </div>
        </div>

        <span className="display-condensed shrink-0 rounded-control border border-contraponto/40 bg-capa px-2.5 py-1 text-title text-contraponto">
          91%
        </span>
      </div>

      <div className="divide-y divide-linha border-t border-linha">
        <div className="flex items-center justify-between gap-2 py-2 text-caption">
          <span className="truncate text-encarte">{t('illustrationAgree')}</span>
          <span className="display-condensed shrink-0 text-body text-contraponto">9.5 · 9.0</span>
        </div>
        <div className="flex items-center justify-between gap-2 py-2 text-caption">
          <span className="truncate text-encarte">{t('illustrationDisagree')}</span>
          <span className="display-condensed shrink-0 text-body text-atrito">8.5 · 4.0</span>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 rounded-control border border-linha bg-capa px-3 py-2 text-caption">
        <span className="font-semibold text-papel">{t('illustrationDiscover')}</span>
        <span className="rounded-pill border border-linha px-2 py-0.5 text-[0.75rem] text-encarte">
          {t('illustrationOffbeat')}
        </span>
      </div>
    </div>
  );
}

export function TourIllustration({ stepId }: { stepId: TourStepId }) {
  switch (stepId) {
    case 'avaliar':
      return <RateAlbumIllustration />;
    case 'grupos':
      return <GroupsRoundIllustration />;
    case 'as-cegas':
      return <BlindRevealIllustration />;
    case 'match':
      return <MatchDiscoverIllustration />;
  }
}

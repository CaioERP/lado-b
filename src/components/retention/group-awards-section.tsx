import Link from 'next/link';
import { Avatar } from '@/components/ui/avatar';
import { List } from '@/components/ui/list-row';
import type { SeasonAwardWinner } from '@/lib/data/retention';
import {
  formatAwardMetric,
  getAwardMeta,
  type SeasonSpec,
} from '@/lib/domain/retention';

interface GroupAwardsSectionProps {
  groupId: string;
  viewerId: string;
  selectedSeason: SeasonSpec;
  availableSeasons: SeasonSpec[];
  awards: SeasonAwardWinner[];
}

export function GroupAwardsSection({
  groupId,
  viewerId,
  selectedSeason,
  availableSeasons,
  awards,
}: GroupAwardsSectionProps) {
  return (
    <section aria-label="Prêmios da temporada" className="space-y-5">
      <div className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="display-condensed text-title text-papel">{selectedSeason.label}</h2>
            <p className="text-caption text-encarte">
              {selectedSeason.rangeLabel} · trimestres civis no horário de Brasília
            </p>
          </div>
        </div>

        <nav aria-label="Escolher temporada" className="flex flex-wrap gap-2">
          {availableSeasons.map((season) => {
            const isActive = season.key === selectedSeason.key;
            return (
              <Link
                key={season.key}
                href={`/grupos/${groupId}?aba=premios&temporada=${season.key}`}
                aria-current={isActive ? 'page' : undefined}
                className={[
                  'inline-flex min-h-11 items-center rounded-pill border px-3.5 py-2 text-caption font-semibold tabular-nums transition-colors',
                  isActive
                    ? 'border-agulha bg-capa text-agulha'
                    : 'border-borda-controle bg-vinil text-encarte hover:border-encarte hover:text-papel',
                ].join(' ')}
              >
                {season.shortLabel}
              </Link>
            );
          })}
        </nav>
      </div>

      {awards.length === 0 ? (
        <div className="space-y-3 border-t border-linha pt-5">
          <p className="max-w-[58ch] text-body text-encarte">
            Ainda não há avaliações suficientes em {selectedSeason.label} para fechar os prêmios. Os
            prêmios aparecem quando os membros somam pelo menos 3 avaliações no grupo dentro do
            trimestre.
          </p>
          <Link
            href={`/buscar?grupo=${groupId}`}
            className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-caption font-semibold text-papel transition-colors hover:bg-linha"
          >
            Adicionar disco ao grupo
          </Link>
        </div>
      ) : (
        <List aria-label={`Vencedores da ${selectedSeason.label}`}>
          {awards.map((award) => {
            const meta = getAwardMeta(award.awardKey);
            const isViewer = award.winner.userId === viewerId;
            const metricText = formatAwardMetric(
              award.awardKey,
              award.metricValue,
              award.sampleCount,
            );

            const accentClass = isViewer
              ? 'text-agulha'
              : meta.accent === 'atrito'
                ? 'text-atrito'
                : meta.accent === 'contraponto'
                  ? 'text-contraponto'
                  : 'text-papel';

            return (
              <li
                key={award.awardKey}
                className={[
                  'flex flex-wrap items-center justify-between gap-4 py-4',
                  isViewer ? 'border-l-2 border-agulha pl-3' : '',
                ].join(' ')}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <h3 className={`display-condensed text-sub ${accentClass}`}>{meta.title}</h3>
                    <span className="text-caption tabular-nums text-encarte">{metricText}</span>
                  </div>
                  <p className="text-caption text-encarte">{meta.explanation}</p>
                </div>

                <Link
                  href={`/u/${award.winner.username}`}
                  className="group inline-flex min-h-11 shrink-0 items-center gap-2.5 rounded-control px-1.5 py-1 transition-colors hover:bg-capa"
                >
                  <Avatar
                    name={award.winner.displayName}
                    src={award.winner.avatarUrl}
                    color={award.winner.avatarColor}
                    size="sm"
                    decorative
                  />
                  <div className="min-w-0 text-left">
                    <p className="truncate text-body font-semibold text-papel group-hover:text-agulha">
                      {award.winner.displayName}
                      {isViewer ? (
                        <span className="ml-1.5 text-caption font-normal text-agulha">(você)</span>
                      ) : null}
                    </p>
                    <p className="truncate text-caption text-encarte">@{award.winner.username}</p>
                  </div>
                </Link>
              </li>
            );
          })}
        </List>
      )}
    </section>
  );
}

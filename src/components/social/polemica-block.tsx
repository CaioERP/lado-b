import Link from 'next/link';
import { Cover } from '@/components/ui/cover';
import { formatScore } from '@/lib/domain/score';
import { formatPolemicaSpreadPtBr, type PolemicaData } from '@/lib/domain/social';

interface PolemicaBlockProps {
  polemica: PolemicaData;
  groupId: string;
  variant: 'group' | 'round';
}

export function PolemicaBlock({ polemica, groupId, variant }: PolemicaBlockProps) {
  const spreadText = formatPolemicaSpreadPtBr(polemica.minScore, polemica.maxScore);
  const minScorePtBr = formatScore(polemica.minScore).replace('.', ',');
  const maxScorePtBr = formatScore(polemica.maxScore).replace('.', ',');
  const heading = variant === 'group' ? 'Polêmica do grupo' : 'Polêmica na rodada';
  const albumHref = `/album/${polemica.albumId}?grupo=${groupId}`;

  return (
    <section
      aria-label={heading}
      data-testid={variant === 'group' ? 'group-polemica' : 'round-polemica'}
      className="border-l-2 border-atrito pl-4 py-1"
    >
      <p className="text-caption font-semibold text-atrito">{heading}</p>

      {variant === 'group' ? (
        <div className="mt-2 flex items-start gap-3.5">
          <Link href={albumHref} className="shrink-0">
            <Cover
              src={polemica.albumCoverUrl}
              alt={`Capa de ${polemica.albumTitle}`}
              size="sm"
              seed={`${polemica.albumArtist}-${polemica.albumTitle}`}
            />
          </Link>

          <div className="min-w-0 flex-1 space-y-1">
            <p className="truncate text-body font-semibold text-papel">
              <Link href={albumHref} className="hover:text-agulha">
                {polemica.albumTitle}
              </Link>
            </p>
            <p className="text-caption tabular-nums text-papel/90">
              {spreadText.charAt(0).toUpperCase() + spreadText.slice(1)}
            </p>
            <p className="text-caption tabular-nums text-encarte">
              <Link
                href={`/u/${polemica.minRater.username}`}
                className="font-semibold text-atrito hover:underline"
              >
                {polemica.minRater.displayName}
              </Link>{' '}
              deu {minScorePtBr} e{' '}
              <Link
                href={`/u/${polemica.maxRater.username}`}
                className="font-semibold text-papel hover:text-agulha"
              >
                {polemica.maxRater.displayName}
              </Link>{' '}
              deu {maxScorePtBr}
            </p>
          </div>
        </div>
      ) : (
        <div className="mt-1 space-y-1">
          <p className="text-body font-semibold tabular-nums text-papel">
            {spreadText.charAt(0).toUpperCase() + spreadText.slice(1)}
          </p>
          <p className="text-caption tabular-nums text-encarte">
            <Link
              href={`/u/${polemica.minRater.username}`}
              className="font-semibold text-atrito hover:underline"
            >
              {polemica.minRater.displayName}
            </Link>{' '}
            deu {minScorePtBr} e{' '}
            <Link
              href={`/u/${polemica.maxRater.username}`}
              className="font-semibold text-papel hover:text-agulha"
            >
              {polemica.maxRater.displayName}
            </Link>{' '}
            deu {maxScorePtBr}
          </p>
        </div>
      )}
    </section>
  );
}

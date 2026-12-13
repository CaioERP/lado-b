'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { Cover } from '@/components/ui/cover';
import { Score } from '@/components/ui/score';
import { unpinTopAlbumAction } from '@/lib/actions/top-albums';
import { buildLoginHref } from '@/lib/auth/public-routes';
import type { ProfileTopAlbumDisplayItem, TopAlbumsMode } from '@/lib/domain/top-albums';

interface TopAlbumsSectionProps {
  albums: ProfileTopAlbumDisplayItem[];
  mode: TopAlbumsMode;
  isOwnProfile: boolean;
  isVisitor?: boolean;
}

export function TopAlbumsSection({
  albums,
  mode,
  isOwnProfile,
  isVisitor = false,
}: TopAlbumsSectionProps) {
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const isAuto = mode === 'auto';
  const heading = isAuto ? 'Maiores notas' : 'Top 4';
  const listAriaLabel = isAuto ? 'Maiores notas' : 'Top 4 discos';
  const scoreTone = isOwnProfile ? 'mine' : 'other';

  function handleUnpin(albumId: string) {
    setError(null);
    setRemovingId(albumId);

    startTransition(async () => {
      const result = await unpinTopAlbumAction(albumId);
      setRemovingId(null);
      if (!result.ok) {
        setError(result.error);
      }
    });
  }

  if (albums.length === 0) {
    if (!isOwnProfile || isAuto) {
      return null;
    }

    return (
      <section
        aria-labelledby="profile-top4-heading"
        className="space-y-2 border-t border-linha pt-6"
      >
        <h2 id="profile-top4-heading" className="text-sub font-semibold text-papel">
          Top 4
        </h2>
        <p className="max-w-[60ch] text-body text-encarte">
          Fixe até 4 discos que você já avaliou para destacar no seu perfil. Abra um disco avaliado
          e clique em &ldquo;Fixar no Top 4&rdquo;.
        </p>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="profile-top4-heading"
      className="space-y-4 border-t border-linha pt-6"
    >
      <div className="space-y-1">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="profile-top4-heading" className="text-sub font-semibold text-papel">
            {heading}
          </h2>
          {!isAuto ? (
            <span className="text-caption tabular-nums text-encarte">{albums.length} de 4</span>
          ) : null}
        </div>

        {isAuto && isOwnProfile ? (
          <p className="flex flex-wrap items-center gap-x-1.5 text-caption text-encarte">
            <span>Mostrando automaticamente suas maiores notas.</span>
            <Link
              href="/perfil/editar#top-albums-mode"
              className="inline-flex min-h-11 items-center font-semibold text-papel underline decoration-linha underline-offset-4 transition-colors hover:text-agulha hover:decoration-agulha"
            >
              Escolher manualmente em Editar perfil
            </Link>
          </p>
        ) : null}
      </div>

      {error ? (
        <p role="alert" className="text-caption text-atrito">
          {error}
        </p>
      ) : null}

      <ol aria-label={listAriaLabel} className="grid grid-cols-4 gap-2 sm:gap-4">
        {albums.map((item) => {
          const isRemovingThis = isPending && removingId === item.albumId;
          const albumHref = isVisitor
            ? buildLoginHref(`/album/${item.albumId}`)
            : `/album/${item.albumId}`;

          return (
            <li key={item.albumId} className="flex flex-col gap-2">
              <Link href={albumHref} className="group block space-y-2 rounded-control">
                <div className="relative">
                  <Cover
                    src={item.coverUrl}
                    alt=""
                    size="full"
                    seed={`${item.artist}-${item.title}`}
                  />
                  {isAuto && typeof item.score === 'number' ? (
                    <span className="absolute bottom-1 right-1 rounded-control bg-vinil/85 px-1.5 py-0.5 leading-none backdrop-blur-sm">
                      <Score
                        value={item.score}
                        size="sm"
                        tone={scoreTone}
                        className="leading-none"
                      />
                    </span>
                  ) : null}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[0.75rem] font-semibold text-papel group-hover:text-agulha sm:text-caption">
                    {item.title}
                  </p>
                  <p className="truncate text-[0.75rem] text-encarte sm:text-caption">
                    {item.artist}
                  </p>
                </div>
              </Link>

              {!isAuto && isOwnProfile ? (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleUnpin(item.albumId)}
                  aria-label={`Remover ${item.title} do Top 4`}
                  className="inline-flex min-h-11 items-center justify-center rounded-control border border-borda-controle bg-vinil px-1 text-[0.75rem] text-encarte transition-colors sm:px-2.5 sm:text-caption hover:border-atrito/60 hover:text-atrito disabled:opacity-50"
                >
                  {isRemovingThis ? 'Removendo…' : 'Remover'}
                </button>
              ) : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

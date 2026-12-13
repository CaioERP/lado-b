'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { Cover } from '@/components/ui/cover';
import { unpinTopAlbumAction } from '@/lib/actions/top-albums';
import { buildLoginHref } from '@/lib/auth/public-routes';
import type { ProfileTopAlbumItem } from '@/lib/data/reviews';

interface TopAlbumsSectionProps {
  albums: ProfileTopAlbumItem[];
  isOwnProfile: boolean;
  isVisitor?: boolean;
}

export function TopAlbumsSection({
  albums,
  isOwnProfile,
  isVisitor = false,
}: TopAlbumsSectionProps) {
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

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
    if (!isOwnProfile) {
      return null;
    }

    return (
      <section aria-labelledby="profile-top4-heading" className="space-y-2 border-t border-linha pt-6">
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
    <section aria-labelledby="profile-top4-heading" className="space-y-4 border-t border-linha pt-6">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="profile-top4-heading" className="text-sub font-semibold text-papel">
          Top 4
        </h2>
        <span className="text-caption tabular-nums text-encarte">{albums.length} de 4</span>
      </div>

      {error ? (
        <p role="alert" className="text-caption text-atrito">
          {error}
        </p>
      ) : null}

      <ol
        aria-label="Top 4 discos"
        className="grid grid-cols-2 gap-3.5 sm:grid-cols-4"
      >
        {albums.map((item) => {
          const isRemovingThis = isPending && removingId === item.albumId;
          const albumHref = isVisitor
            ? buildLoginHref(`/album/${item.albumId}`)
            : `/album/${item.albumId}`;

          return (
            <li key={item.albumId} className="flex flex-col gap-2">
              <Link
                href={albumHref}
                className="group block space-y-2 rounded-control"
              >
                <Cover
                  src={item.coverUrl}
                  alt={`Capa de ${item.title}`}
                  size="full"
                  seed={`${item.artist}-${item.title}`}
                />
                <div className="min-w-0">
                  <p className="truncate text-caption font-semibold text-papel group-hover:text-agulha">
                    {item.title}
                  </p>
                  <p className="truncate text-caption text-encarte">{item.artist}</p>
                </div>
              </Link>

              {isOwnProfile ? (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleUnpin(item.albumId)}
                  aria-label={`Remover ${item.title} do Top 4`}
                  className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-vinil px-2.5 text-caption text-encarte transition-colors hover:border-atrito/60 hover:text-atrito disabled:opacity-50"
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

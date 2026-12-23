import type { StreamingLinks as StreamingLinksData } from '@/lib/domain/streaming';

export interface StreamingLinksProps {
  id?: string;
  /** Accessible name for the group of links ("Onde ouvir este disco"). */
  label: string;
  streaming: StreamingLinksData;
  onSelect?: () => void;
  className?: string;
}

const linkClassName =
  'inline-flex min-h-11 items-center justify-center rounded-control border border-borda-controle bg-vinil px-3.5 py-2 text-caption font-semibold text-papel transition-colors hover:border-papel/70 hover:bg-linha/60';

/** The three external "where to listen" links: Deezer, Spotify and YouTube Music. */
export function StreamingLinks({
  id,
  label,
  streaming,
  onSelect,
  className = 'flex flex-wrap items-center gap-2 rounded-control border border-linha bg-capa p-2',
}: StreamingLinksProps) {
  const links = [
    { name: 'Deezer', href: streaming.deezer },
    { name: 'Spotify', href: streaming.spotify },
    { name: 'YouTube Music', href: streaming.youtubeMusic },
  ];

  return (
    <div id={id} aria-label={label} className={className}>
      {links.map((link) => (
        <a
          key={link.name}
          href={link.href}
          target="_blank"
          rel="noopener noreferrer"
          onClick={onSelect}
          className={linkClassName}
        >
          {link.name}
        </a>
      ))}
    </div>
  );
}

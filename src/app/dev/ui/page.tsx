import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Cover } from '@/components/ui/cover';
import { List, ListRow } from '@/components/ui/list-row';
import { Score } from '@/components/ui/score';
import { Surface } from '@/components/ui/surface';
import { Wordmark } from '@/components/ui/wordmark';
import { AVATAR_COLORS } from '@/lib/design/tokens';
import { SheetDemo } from './sheet-demo';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Galeria de componentes',
};

const SAMPLE_COVER_CLUBE =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240">' +
      '<defs><linearGradient id="g1" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0%" stop-color="#355C4E"/><stop offset="100%" stop-color="#1E2B26"/>' +
      '</linearGradient></defs>' +
      '<rect width="240" height="240" fill="url(#g1)"/>' +
      '<circle cx="120" cy="112" r="64" fill="#D9C7A3" fill-opacity="0.22"/>' +
      '<rect x="24" y="168" width="192" height="48" fill="#141917" fill-opacity="0.65"/>' +
      '</svg>',
  );

const SAMPLE_COVER_BLONDE =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240">' +
      '<rect width="240" height="240" fill="#EAE6DC"/>' +
      '<rect x="44" y="44" width="152" height="152" fill="#2A5B47"/>' +
      '<circle cx="120" cy="116" r="34" fill="#B5D4B8"/>' +
      '</svg>',
  );

const SAMPLE_AVATAR_IMAGE =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80">' +
      '<rect width="80" height="80" fill="#2E3A48"/>' +
      '<circle cx="40" cy="31" r="14" fill="#E3D5C0"/>' +
      '<path d="M16 74c4-14 14-21 24-21s20 7 24 21" fill="#8BA6C4"/>' +
      '</svg>',
  );

const COLOR_TOKENS = [
  { name: 'Vinil', hex: '#0F0F0E', role: 'Fundo principal', swatchClass: 'bg-vinil' },
  { name: 'Capa', hex: '#1A1A18', role: 'Superfícies interativas', swatchClass: 'bg-capa' },
  { name: 'Papel', hex: '#F2F0EA', role: 'Texto principal', swatchClass: 'bg-papel' },
  { name: 'Encarte', hex: '#A3A097', role: 'Texto secundário', swatchClass: 'bg-encarte' },
  { name: 'Agulha', hex: '#D7F75B', role: 'Você e suas ações', swatchClass: 'bg-agulha' },
  { name: 'Contraponto', hex: '#B9A6FF', role: 'Outros e match', swatchClass: 'bg-contraponto' },
  { name: 'Atrito', hex: '#FF8A65', role: 'Discordância e erro', swatchClass: 'bg-atrito' },
  { name: 'Linha', hex: '#2A2A26', role: 'Divisórias e bordas', swatchClass: 'bg-linha' },
] as const;

const AVATAR_SAMPLES = [
  { name: 'Nina', color: AVATAR_COLORS[0] },
  { name: 'Rafa Costa', color: AVATAR_COLORS[1] },
  { name: 'Bia', color: AVATAR_COLORS[2] },
  { name: 'Léo Mendes', color: AVATAR_COLORS[3] },
  { name: 'Theo', color: AVATAR_COLORS[4] },
  { name: 'Érica Dias', color: AVATAR_COLORS[5] },
  { name: 'Caio', color: AVATAR_COLORS[6] },
  { name: 'Você', color: AVATAR_COLORS[7] },
] as const;

const NAV_LINKS = [
  { href: '#tokens', label: 'Cores e tipo' },
  { href: '#score', label: 'Nota' },
  { href: '#cover', label: 'Capa' },
  { href: '#avatar', label: 'Avatar' },
  { href: '#list', label: 'Lista' },
  { href: '#surface', label: 'Superfície' },
  { href: '#button', label: 'Botões' },
  { href: '#sheet', label: 'Folha' },
] as const;

export default function DevUiGalleryPage() {
  if (process.env.NODE_ENV !== 'development') {
    notFound();
  }

  return (
    <div className="min-h-dvh bg-vinil text-papel lg:mx-auto lg:grid lg:max-w-[1040px] lg:grid-cols-[200px_minmax(0,680px)] lg:gap-10 lg:px-6">
      <header className="border-b border-linha px-5 py-4 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:justify-between lg:border-b-0 lg:border-r lg:border-linha lg:px-0 lg:py-8 lg:pr-6">
        <div className="flex items-center justify-between lg:block">
          <Wordmark size="sm" />
          <span className="text-caption text-encarte lg:mt-2 lg:block">Galeria de componentes</span>
        </div>

        <nav aria-label="Seções da galeria" className="hidden lg:block">
          <ul className="space-y-1">
            {NAV_LINKS.map((item) => (
              <li key={item.href}>
                <a
                  href={item.href}
                  className="flex min-h-11 items-center rounded-control px-2 text-body text-encarte transition-colors hover:bg-capa hover:text-papel"
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <p className="hidden text-caption text-encarte lg:block">
          Visível apenas em desenvolvimento.
        </p>
      </header>

      <main className="mx-auto w-full max-w-[680px] space-y-12 px-5 py-8 lg:mx-0 lg:px-0 lg:py-10">
        <section>
          <h1 className="display-condensed text-headline text-papel">Sistema visual do Lado B</h1>
          <p className="mt-2 max-w-[60ch] text-body text-encarte">
            Referência viva de tokens, tipografia Archivo (normal e condensada) e componentes base.
          </p>
        </section>

        <section id="tokens" className="space-y-6 border-t border-linha pt-8">
          <h2 className="display-condensed text-title text-papel">Cores e tipografia</h2>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {COLOR_TOKENS.map((token) => (
              <div key={token.name} className="space-y-1.5">
                <div
                  className={`h-12 w-full rounded-control border border-linha ${token.swatchClass}`}
                  aria-hidden="true"
                />
                <p className="text-body font-semibold text-papel">{token.name}</p>
                <p className="text-caption tabular-nums text-encarte">{token.hex}</p>
                <p className="text-caption text-encarte">{token.role}</p>
              </div>
            ))}
          </div>

          <div className="space-y-3 border-t border-linha pt-6">
            <p className="text-caption text-encarte">
              Comparação do eixo de largura da fonte Archivo no mesmo tamanho (31px, peso 800):
            </p>
            <div className="space-y-2">
              <p
                data-testid="font-normal-sample"
                className="text-headline font-extrabold tabular-nums text-encarte"
              >
                Clube da Esquina 9.5
              </p>
              <p
                data-testid="font-condensed-sample"
                className="display-condensed text-headline text-papel"
              >
                Clube da Esquina 9.5
              </p>
            </div>
          </div>

          <List aria-label="Escala tipográfica">
            <ListRow
              trailing={<span className="text-caption tabular-nums text-encarte">13px</span>}
            >
              <span className="text-caption text-encarte">Legenda e metadados secundários</span>
            </ListRow>
            <ListRow
              trailing={<span className="text-caption tabular-nums text-encarte">16px</span>}
            >
              <span className="text-body text-papel">Corpo de texto e resenhas</span>
            </ListRow>
            <ListRow
              trailing={<span className="text-caption tabular-nums text-encarte">20px</span>}
            >
              <span className="text-sub font-semibold text-papel">Subtítulo e nota pequena</span>
            </ListRow>
            <ListRow
              trailing={<span className="text-caption tabular-nums text-encarte">25px</span>}
            >
              <span className="display-condensed text-title text-papel">Título de álbum</span>
            </ListRow>
            <ListRow
              trailing={<span className="text-caption tabular-nums text-encarte">31px</span>}
            >
              <span className="display-condensed text-headline text-papel">Título de tela</span>
            </ListRow>
          </List>
        </section>

        <section id="score" className="space-y-6 border-t border-linha pt-8">
          <h2 className="display-condensed text-title text-papel">Nota</h2>

          <div className="flex flex-wrap items-baseline gap-x-8 gap-y-4">
            <div className="space-y-1">
              <Score value={9.5} size="xl" tone="mine" />
              <p className="text-caption text-papel">xl (96px)</p>
              <p className="text-caption text-encarte">mine</p>
            </div>
            <div className="space-y-1">
              <Score value={8.5} size="lg" tone="other" />
              <p className="text-caption text-papel">lg (61px)</p>
              <p className="text-caption text-encarte">other</p>
            </div>
            <div className="space-y-1">
              <Score value={4.0} size="md" tone="conflict" />
              <p className="text-caption text-papel">md (31px)</p>
              <p className="text-caption text-encarte">conflict</p>
            </div>
            <div className="space-y-1">
              <Score value={10} size="sm" tone="mine" />
              <p className="text-caption text-papel">sm (20px)</p>
              <p className="text-caption text-encarte">nota 10</p>
            </div>
            <div className="space-y-1">
              <Score value={null} size="md" tone="other" />
              <p className="text-caption text-papel">md (vazio)</p>
              <p className="text-caption text-encarte">Sem nota</p>
            </div>
          </div>
        </section>

        <section id="cover" className="space-y-6 border-t border-linha pt-8">
          <h2 className="display-condensed text-title text-papel">Capa</h2>

          <div className="flex flex-wrap items-end gap-4">
            <div className="space-y-1.5">
              <Cover src={SAMPLE_COVER_CLUBE} alt="Clube da Esquina" size="xs" />
              <p className="text-caption text-encarte">xs</p>
            </div>
            <div className="space-y-1.5">
              <Cover src={SAMPLE_COVER_BLONDE} alt="Blonde" size="sm" />
              <p className="text-caption text-encarte">sm</p>
            </div>
            <div className="space-y-1.5">
              <Cover src={SAMPLE_COVER_CLUBE} alt="Clube da Esquina" size="md" />
              <p className="text-caption text-encarte">md</p>
            </div>
            <div className="space-y-1.5">
              <Cover src={SAMPLE_COVER_BLONDE} alt="Blonde" size="lg" />
              <p className="text-caption text-encarte">lg</p>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-caption text-encarte">
              Placeholders neutros determinísticos quando não há imagem:
            </p>
            <div className="flex flex-wrap items-end gap-4">
              <Cover alt="Acabou Chorare" size="md" />
              <Cover alt="Construção" size="md" />
              <Cover alt="Transa" size="md" />
              <Cover alt="Sobrevivendo no Inferno" size="md" />
            </div>
          </div>
        </section>

        <section id="avatar" className="space-y-6 border-t border-linha pt-8">
          <h2 className="display-condensed text-title text-papel">Avatar</h2>

          <div className="flex flex-wrap items-center gap-4">
            <Avatar name="Nina" color={AVATAR_COLORS[0]} size="sm" />
            <Avatar name="Rafa Costa" color={AVATAR_COLORS[1]} size="md" />
            <Avatar name="Você" color={AVATAR_COLORS[7]} size="lg" />
            <Avatar name="Bia" src={SAMPLE_AVATAR_IMAGE} size="md" />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {AVATAR_SAMPLES.map((person) => (
              <div key={person.name} className="flex items-center gap-2">
                <Avatar name={person.name} color={person.color} size="sm" decorative />
                <span className="text-caption text-encarte">{person.name}</span>
              </div>
            ))}
          </div>
        </section>

        <section id="list" className="space-y-6 border-t border-linha pt-8">
          <h2 className="display-condensed text-title text-papel">Lista</h2>

          <div className="space-y-2">
            <h3 className="text-body font-semibold text-papel">Linhas estáticas (sem chevron)</h3>
            <List aria-label="Atividade recente">
              <ListRow
                leading={<Avatar name="Nina" color={AVATAR_COLORS[0]} size="sm" decorative />}
                trailing={<Score value={9.5} size="sm" tone="other" />}
              >
                <p className="truncate text-body text-papel">Nina avaliou Blonde</p>
                <p className="text-caption text-encarte">Há 12 min</p>
              </ListRow>
              <ListRow
                leading={<Avatar name="Léo" color={AVATAR_COLORS[3]} size="sm" decorative />}
                trailing={<Score value={4.0} size="sm" tone="conflict" />}
              >
                <p className="truncate text-body text-papel">Léo avaliou Brat</p>
                <p className="text-caption text-encarte">Discordância forte</p>
              </ListRow>
              <ListRow
                leading={<Avatar name="Você" color={AVATAR_COLORS[7]} size="sm" decorative />}
                trailing={<Score value={10} size="sm" tone="mine" />}
              >
                <p className="truncate text-body text-papel">Você avaliou Clube da Esquina</p>
                <p className="text-caption text-encarte">Ontem</p>
              </ListRow>
            </List>
          </div>

          <div className="space-y-2">
            <h3 className="text-body font-semibold text-papel">
              Linhas navegáveis (com href e chevron)
            </h3>
            <List aria-label="Discos recentes">
              <ListRow
                href="#score"
                leading={<Cover src={SAMPLE_COVER_CLUBE} alt="Clube da Esquina" size="sm" />}
                trailing={<Score value={9.5} size="sm" tone="mine" />}
              >
                <p className="truncate text-body font-semibold text-papel">Clube da Esquina</p>
                <p className="truncate text-caption text-encarte">Milton Nascimento e Lô Borges</p>
              </ListRow>
              <ListRow
                href="#cover"
                leading={<Cover alt="Acabou Chorare" size="sm" />}
                trailing={<Score value={null} size="sm" tone="other" />}
              >
                <p className="truncate text-body font-semibold text-papel">Acabou Chorare</p>
                <p className="truncate text-caption text-encarte">Novos Baianos</p>
              </ListRow>
            </List>
          </div>
        </section>

        <section id="surface" className="space-y-4 border-t border-linha pt-8">
          <h2 className="display-condensed text-title text-papel">Superfície (Capa)</h2>
          <p className="text-caption text-encarte">
            Reservada para o que é interativo ou está aberto, como a rodada da semana.
          </p>

          <Surface as="article" padding="md" className="space-y-4">
            <div>
              <h3 className="display-condensed text-title text-papel">Rodada 13</h3>
              <p className="mt-0.5 text-caption text-encarte">Domingo de disco</p>
            </div>

            <div className="flex items-center gap-3.5">
              <Cover src={SAMPLE_COVER_CLUBE} alt="Clube da Esquina" size="md" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sub font-semibold text-papel">Clube da Esquina</p>
                <p className="truncate text-body text-encarte">Milton Nascimento e Lô Borges</p>
                <p className="text-caption tabular-nums text-encarte">1972</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-linha pt-4">
              <p className="text-caption tabular-nums text-encarte">4 de 6 já avaliaram</p>
              <Button variant="secondary">Avaliar</Button>
            </div>
          </Surface>
        </section>

        <section id="button" className="space-y-6 border-t border-linha pt-8">
          <h2 className="display-condensed text-title text-papel">Botões</h2>

          <div className="flex flex-wrap gap-3">
            <Button variant="primary">Publicar nota</Button>
            <Button variant="secondary">Copiar link</Button>
            <Button variant="ghost">Cancelar</Button>
            <Button variant="danger">Sair do grupo</Button>
          </div>

          <div className="flex flex-wrap gap-3">
            <Button variant="primary" disabled>
              Desabilitado
            </Button>
            <Button variant="secondary" loading>
              Salvando…
            </Button>
            <Button variant="danger" loading>
              Removendo…
            </Button>
          </div>

          <div className="max-w-xs">
            <Button variant="secondary" fullWidth>
              Largura total
            </Button>
          </div>
        </section>

        <section id="sheet" className="space-y-4 border-t border-linha pt-8">
          <h2 className="display-condensed text-title text-papel">Folha e diálogo</h2>
          <p className="text-caption text-encarte">
            Construída sobre o elemento nativo dialog: Escape fecha, foco entra e volta para o
            gatilho, clique fora fecha.
          </p>
          <SheetDemo sampleCoverSrc={SAMPLE_COVER_CLUBE} />
        </section>
      </main>
    </div>
  );
}

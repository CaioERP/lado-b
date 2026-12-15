import type { Metadata } from 'next';
import Link from 'next/link';
import { SkipLink } from '@/components/app/skip-link';
import { RevealDemo } from '@/components/marketing/reveal-demo';
import { TourIllustration } from '@/components/marketing/tour-illustrations';
import { Wordmark } from '@/components/ui/wordmark';
import { getCurrentSession } from '@/lib/data/profiles';
import { TOUR_STEPS } from '@/lib/domain/tour';

export const dynamic = 'force-dynamic';

const LANDING_TITLE = 'Lado B — Notas de discos entre amigos';
const LANDING_DESCRIPTION =
  'Crie grupos com amigos, escolha discos em rodízio, dê notas às cegas de 0 a 10 e revele tudo junto quando a rodada fechar.';

export const metadata: Metadata = {
  title: {
    absolute: LANDING_TITLE,
  },
  description: LANDING_DESCRIPTION,
  alternates: {
    canonical: '/',
  },
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    type: 'website',
    locale: 'pt_BR',
    url: '/',
    siteName: 'Lado B',
    title: LANDING_TITLE,
    description: LANDING_DESCRIPTION,
  },
};

const [, GROUPS_TOUR_STEP, BLIND_TOUR_STEP, MATCH_TOUR_STEP] = TOUR_STEPS;
const RATE_TOUR_STEP = TOUR_STEPS[0];

const ROUND_FLOW_STEPS = [
  {
    title: 'Alguém escolhe o disco',
    body: GROUPS_TOUR_STEP.body,
  },
  {
    title: 'Todo mundo ouve e avalia às cegas',
    body: `${RATE_TOUR_STEP.body} ${BLIND_TOUR_STEP.body}`,
  },
  {
    title: 'A rodada fecha e as notas viram juntas',
    body: 'Quando todo mundo avalia (em até 24h), quem escolheu ou um admin encerra antes, ou o prazo acaba, o disco vira para o lado B: as notas aparecem uma por uma e fecham com a nota do grupo.',
  },
  {
    title: 'A conversa começa com o grupo',
    body: 'Comente nas avaliações, reaja às notas e descubra quem puxou a média ou abriu uma polêmica.',
  },
] as const;

const BEYOND_ROUNDS_ITEMS = [
  {
    title: 'Faixa favorita e nota por faixa',
    body: 'Além da nota do disco inteiro, destaque sua faixa favorita e dê nota individual para cada música.',
  },
  {
    title: 'Match de gosto',
    body: MATCH_TOUR_STEP.body,
  },
  {
    title: 'Fila para ouvir depois',
    body: 'Salve indicações de amigos ou discos que você encontrou na busca para ouvir com calma depois.',
  },
  {
    title: 'Retrospectiva',
    body: 'Veja o resumo das suas notas, seus discos mais bem avaliados e os números dos seus grupos.',
  },
  {
    title: 'No celular, como app e com avisos',
    body: 'Instale o Lado B na tela inicial e ative notificações no celular para saber quando for sua vez de escolher ou quando a rodada virar. No iPhone, basta adicionar à tela de início pelo Safari.',
  },
] as const;

const FAQ_ITEMS = [
  {
    question: 'Quanto custa?',
    answer: 'É de graça. Sem plano pago, sem anúncio e sem venda de dados.',
  },
  {
    question: 'Preciso de Spotify?',
    answer:
      'Não. Você ouve onde preferir — no streaming, no vinil ou no arquivo local — e o Lado B guarda e compara as notas. Nas páginas dos discos há atalhos rápidos para buscar no Spotify, Deezer e YouTube Music.',
  },
  {
    question: 'Quem vê minhas notas?',
    answer:
      'Por padrão, seu perfil e suas avaliações finalizadas ficam públicos para quem tiver o link. Se preferir, dá para desligar o perfil público a qualquer momento nas configurações — aí só quem tem conta no Lado B vê seu perfil. Seus grupos e as notas de rodadas abertas às cegas nunca aparecem para visitantes nem para quem ainda não avaliou.',
  },
  {
    question: 'Posso apagar minha conta?',
    answer:
      'Sim. Em Editar perfil você pode baixar uma cópia em JSON dos seus dados e excluir sua conta permanentemente, apagando avaliações, comentários, reações, seguidores e fila.',
  },
] as const;

const PRIMARY_LINK_CLASS =
  'inline-flex min-h-11 min-w-11 items-center justify-center rounded-control border border-transparent bg-agulha px-5 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90 active:bg-agulha/80';

const SECONDARY_LINK_CLASS =
  'inline-flex min-h-11 min-w-11 items-center justify-center rounded-control border border-borda-controle bg-capa px-5 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha active:bg-linha/80';

export default async function ConhecaPage() {
  const session = await getCurrentSession();
  const isLoggedIn = Boolean(session);

  return (
    <div className="min-h-dvh bg-vinil text-papel">
      <SkipLink />

      <header className="border-b border-linha">
        <div className="mx-auto flex w-full max-w-[1040px] items-center justify-between gap-4 px-5 py-4">
          <Link
            href={isLoggedIn ? '/' : '/conheca'}
            aria-label="Lado B"
            className="inline-flex min-h-11 items-center"
          >
            <Wordmark size="lg" />
          </Link>

          <nav aria-label="Acesso rápido" className="flex items-center gap-2">
            {isLoggedIn ? (
              <Link
                href="/"
                className="inline-flex min-h-11 items-center rounded-control px-3 text-body font-semibold text-papel transition-colors hover:bg-capa"
              >
                Abrir o Lado B
              </Link>
            ) : (
              <Link
                href="/login"
                className="inline-flex min-h-11 items-center rounded-control px-3 text-body font-semibold text-encarte transition-colors hover:bg-capa hover:text-papel"
              >
                Entrar
              </Link>
            )}
          </nav>
        </div>
      </header>

      <main
        id="conteudo-principal"
        tabIndex={-1}
        className="mx-auto w-full max-w-[1040px] px-5 py-10 focus:outline-none sm:py-14"
      >
        {/* Top section: Hero copy + interactive "virar o disco" demo (2 columns on desktop) */}
        <section
          aria-labelledby="landing-hero-heading"
          className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] lg:items-start lg:gap-12"
        >
          <div className="max-w-[60ch] space-y-6">
            <h1
              id="landing-hero-heading"
              className="display-condensed text-[2.5rem] leading-[1.02] text-papel sm:text-[3.25rem]"
            >
              Notas de discos entre amigos
            </h1>

            <p className="max-w-[54ch] text-body text-encarte sm:text-sub sm:leading-relaxed">
              Crie um grupo, escolha um disco por vez, dê sua nota às cegas e veja como todo mundo
              votou quando a rodada fechar.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {isLoggedIn ? (
                <Link href="/" className={PRIMARY_LINK_CLASS}>
                  Abrir o Lado B
                </Link>
              ) : (
                <>
                  <Link href="/login?modo=criar" className={PRIMARY_LINK_CLASS}>
                    Criar conta
                  </Link>
                  <Link href="/login" className={SECONDARY_LINK_CLASS}>
                    Já tenho conta
                  </Link>
                </>
              )}
            </div>

            <p className="max-w-[52ch] text-caption text-encarte">
              De graça, sem anúncio e sem precisar conectar conta de streaming.
            </p>
          </div>

          <RevealDemo />
        </section>

        {/* Numbered sequence: how a round works */}
        <section
          aria-labelledby="landing-how-heading"
          className="mt-16 max-w-[70ch] space-y-6 border-t border-linha pt-12 sm:mt-20 sm:pt-14"
        >
          <div className="space-y-2">
            <h2 id="landing-how-heading" className="display-condensed text-headline text-papel">
              Como funciona uma rodada
            </h2>
            <p className="text-body text-encarte">
              Cada rodada tem começo, prazo para ouvir e o momento de virar o disco junto.
            </p>
          </div>

          <ol className="divide-y divide-linha border-y border-linha">
            {ROUND_FLOW_STEPS.map((step, index) => (
              <li key={step.title} className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-4 py-5">
                <span
                  aria-hidden="true"
                  className="display-condensed pt-0.5 text-title text-contraponto"
                >
                  {String(index + 1).padStart(2, '0')}
                </span>
                <div className="space-y-1.5">
                  <h3 className="text-sub font-semibold text-papel">{step.title}</h3>
                  <p className="text-body text-encarte">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* Beyond rounds: divided list + reused tour illustration preview */}
        <section
          aria-labelledby="landing-beyond-heading"
          className="mt-16 space-y-8 border-t border-linha pt-12 sm:mt-20 sm:pt-14"
        >
          <div className="max-w-[70ch] space-y-2">
            <h2 id="landing-beyond-heading" className="display-condensed text-headline text-papel">
              Além das rodadas
            </h2>
            <p className="text-body text-encarte">
              Tudo o que você avalia constrói seu histórico, seu match com amigos e suas próximas
              audições.
            </p>
          </div>

          <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-start lg:gap-12">
            <ul className="max-w-[70ch] divide-y divide-linha border-y border-linha">
              {BEYOND_ROUNDS_ITEMS.map((item) => (
                <li key={item.title} className="space-y-1.5 py-5">
                  <h3 className="text-sub font-semibold text-papel">{item.title}</h3>
                  <p className="text-body text-encarte">{item.body}</p>
                </li>
              ))}
            </ul>

            <div aria-hidden="true" className="space-y-4">
              <div className="rounded-control border border-linha bg-vinil p-4">
                <TourIllustration stepId="match" />
              </div>
              <div className="rounded-control border border-linha bg-vinil p-4">
                <TourIllustration stepId="grupos" />
              </div>
            </div>
          </div>
        </section>

        {/* Quick FAQ using native <details>/<summary> */}
        <section
          aria-labelledby="landing-faq-heading"
          className="mt-16 max-w-[70ch] space-y-6 border-t border-linha pt-12 sm:mt-20 sm:pt-14"
        >
          <h2 id="landing-faq-heading" className="display-condensed text-headline text-papel">
            Perguntas rápidas
          </h2>

          <div className="divide-y divide-linha border-y border-linha">
            {FAQ_ITEMS.map((item) => (
              <details key={item.question} className="group py-1">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 py-3 text-body font-semibold text-papel transition-colors hover:text-agulha [&::-webkit-details-marker]:hidden">
                  <span>{item.question}</span>
                  <span
                    aria-hidden="true"
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center text-sub font-normal text-encarte transition-transform group-open:rotate-45"
                  >
                    +
                  </span>
                </summary>
                <p className="pb-4 pr-8 text-body text-encarte">{item.answer}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Final CTA */}
        <section
          aria-labelledby="landing-cta-heading"
          className="mt-16 max-w-[70ch] space-y-5 border-t border-linha pt-12 sm:mt-20 sm:pt-14"
        >
          <h2 id="landing-cta-heading" className="display-condensed text-headline text-papel">
            {isLoggedIn ? 'Sua vez de ouvir' : 'Chame o grupo para a primeira rodada'}
          </h2>
          <p className="max-w-[54ch] text-body text-encarte">
            {isLoggedIn
              ? 'Volte para suas rodadas, avaliações e grupos no Lado B.'
              : 'Crie sua conta em segundos, monte um grupo com link de convite e escolha o primeiro disco.'}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {isLoggedIn ? (
              <Link href="/" className={PRIMARY_LINK_CLASS}>
                Abrir o Lado B
              </Link>
            ) : (
              <>
                <Link href="/login?modo=criar" className={PRIMARY_LINK_CLASS}>
                  Criar conta
                </Link>
                <Link href="/login" className={SECONDARY_LINK_CLASS}>
                  Já tenho conta
                </Link>
              </>
            )}
          </div>
        </section>
      </main>

      <footer className="mt-12 border-t border-linha">
        <div className="mx-auto flex w-full max-w-[1040px] flex-wrap items-center justify-between gap-4 px-5 py-6">
          <Wordmark size="sm" />
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
            <Link
              href="/privacidade"
              className="inline-flex min-h-11 items-center px-2 text-caption text-encarte underline underline-offset-4 transition-colors hover:text-papel"
            >
              Privacidade e termos
            </Link>
            <Link
              href={isLoggedIn ? '/' : '/login'}
              className="inline-flex min-h-11 items-center px-2 text-caption text-encarte underline underline-offset-4 transition-colors hover:text-papel"
            >
              {isLoggedIn ? 'Abrir o Lado B' : 'Entrar'}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

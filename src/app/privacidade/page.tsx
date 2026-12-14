import type { Metadata } from 'next';
import Link from 'next/link';
import { SkipLink } from '@/components/app/skip-link';
import { Surface } from '@/components/ui/surface';
import { Wordmark } from '@/components/ui/wordmark';
import { getServerUser } from '@/lib/supabase/server';

export const metadata: Metadata = {
  title: 'Privacidade e termos',
  description: 'Como o Lado B coleta, usa e protege seus dados, além dos termos básicos de uso.',
};

export default async function PrivacidadePage() {
  const user = await getServerUser();
  const backHref = user ? '/' : '/login';
  const backLabel = user ? 'Voltar ao Lado B' : 'Voltar para entrar';

  return (
    <div className="min-h-dvh bg-vinil text-papel">
      <SkipLink />

      <header className="border-b border-linha">
        <div className="mx-auto flex max-w-[680px] items-center justify-between px-5 py-4">
          <Link href={backHref} className="inline-flex min-h-11 items-center" aria-label="Lado B">
            <Wordmark size="sm" />
          </Link>
          <Link
            href={backHref}
            className="inline-flex min-h-11 items-center rounded-control px-3 text-caption font-semibold text-encarte transition-colors hover:bg-capa hover:text-papel"
          >
            {backLabel}
          </Link>
        </div>
      </header>

      <main
        id="conteudo-principal"
        tabIndex={-1}
        className="mx-auto max-w-[680px] space-y-8 px-5 py-8 focus:outline-none sm:py-10"
      >
        <Surface as="section" padding="sm" aria-label="Aviso de rascunho">
          <p className="text-caption font-semibold text-papel">Rascunho para revisão</p>
          <p className="mt-1 max-w-[68ch] text-caption text-encarte">
            Este texto é uma versão provisória da política de privacidade e termos de uso do Lado B,
            criada para revisão do responsável antes da publicação oficial.
          </p>
        </Surface>

        <header className="space-y-2">
          <h1 className="display-condensed text-headline text-papel">Privacidade e termos</h1>
          <p className="max-w-[68ch] text-body text-encarte">
            O Lado B é um espaço entre amigos para avaliar discos e comparar notas. Aqui explicamos,
            em linguagem direta, quais dados guardamos e como eles são usados.
          </p>
        </header>

        <article className="space-y-8 border-t border-linha pt-8">
          <section className="space-y-2.5">
            <h2 className="display-condensed text-title text-papel">O que coletamos</h2>
            <ul className="max-w-[68ch] list-disc space-y-2 pl-5 text-body text-encarte">
              <li>
                <strong className="font-semibold text-papel">Conta Google:</strong> nome, endereço
                de e-mail e foto de perfil enviados no login, usados para autenticar sua conta e
                preencher seu perfil inicial.
              </li>
              <li>
                <strong className="font-semibold text-papel">Perfil no Lado B:</strong> seu
                @username, nome de exibição, bio, cor de avatar e qualquer foto de perfil que você
                enviar.
              </li>
              <li>
                <strong className="font-semibold text-papel">Atividade no app:</strong> perfis que
                você segue, avaliações de discos, notas, faixas favoritas, listas e participações em
                grupos e rodadas.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5 border-t border-linha pt-6">
            <h2 className="display-condensed text-title text-papel">Por que coletamos</h2>
            <p className="max-w-[68ch] text-body text-encarte">
              Usamos esses dados apenas para o funcionamento do Lado B: manter você autenticado,
              mostrar seu perfil e suas avaliações para outros usuários logados, calcular afinidade
              de gosto musical (match) e organizar grupos e rodadas entre amigos. Também
              acompanhamos números agregados de uso (como quantas pessoas e grupos usam o app) para
              entender e melhorar o Lado B, e o responsável pelo aplicativo pode ver dados básicos
              de atividade da conta (nome, @username, data de entrada e última atividade) para esse
              fim.
            </p>
          </section>

          <section className="space-y-2.5 border-t border-linha pt-6">
            <h2 className="display-condensed text-title text-papel">Onde seus dados ficam</h2>
            <p className="max-w-[68ch] text-body text-encarte">
              O Lado B utiliza dois provedores de infraestrutura para operar o serviço:
            </p>
            <ul className="max-w-[68ch] list-disc space-y-2 pl-5 text-body text-encarte">
              <li>
                <strong className="font-semibold text-papel">Supabase:</strong> banco de dados,
                autenticação de contas e armazenamento de fotos de avatar.
              </li>
              <li>
                <strong className="font-semibold text-papel">Vercel:</strong> hospedagem e entrega
                da aplicação web.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5 border-t border-linha pt-6">
            <h2 className="display-condensed text-title text-papel">
              Sem anúncios e sem venda de dados
            </h2>
            <p className="max-w-[68ch] text-body text-encarte">
              Não exibimos anúncios, não usamos rastreadores publicitários e nunca vendemos,
              alugamos ou compartilhamos seus dados pessoais com terceiros para fins comerciais.
              Perfis e avaliações só ficam visíveis para pessoas autenticadas no app.
            </p>
          </section>

          <section className="space-y-2.5 border-t border-linha pt-6">
            <h2 className="display-condensed text-title text-papel">
              Como editar ou pedir exclusão
            </h2>
            <p className="max-w-[68ch] text-body text-encarte">
              Você pode atualizar seu nome, @username, bio e remover sua foto de perfil a qualquer
              momento na tela de edição de perfil. Para solicitar uma cópia dos seus dados ou a
              exclusão definitiva da sua conta e de todo o histórico associado, fale diretamente com
              o responsável pelo Lado B (em breve, o pedido de exportação e exclusão também estará
              disponível nas configurações da conta).
            </p>
          </section>

          <section className="space-y-2.5 border-t border-linha pt-6">
            <h2 className="display-condensed text-title text-papel">Termos básicos de uso</h2>
            <p className="max-w-[68ch] text-body text-encarte">
              Ao usar o Lado B, você concorda em manter o ambiente respeitoso entre amigos, não usar
              nomes de usuário reservados ou que se passem por outra pessoa e não enviar imagens
              ilegais ou ofensivas como avatar. O serviço é oferecido gratuitamente, sem garantias
              comerciais de disponibilidade contínua.
            </p>
          </section>
        </article>
      </main>
    </div>
  );
}

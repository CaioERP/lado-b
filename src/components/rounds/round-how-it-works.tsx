export function RoundHowItWorks({ className = '' }: { className?: string }) {
  return (
    <details className={['group border-t border-linha pt-1', className].filter(Boolean).join(' ')}>
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-caption text-encarte transition-colors hover:text-papel [&::-webkit-details-marker]:hidden">
        <span>Como funciona a rodada</span>
        <span
          aria-hidden="true"
          className="inline-block transition-transform motion-reduce:transition-none group-open:rotate-180"
        >
          ▾
        </span>
      </summary>
      <p className="max-w-[58ch] pb-1 text-caption text-encarte">
        A cada rodada um membro escolhe o disco no rodízio. Todo mundo avalia às cegas dentro do
        prazo — as notas dos amigos só aparecem depois que você publica a sua ou quando a rodada
        fecha. Depois que todo mundo avalia, a rodada fecha em até 24 horas; quem escolheu o disco
        ou um admin também pode encerrar antes.
      </p>
    </details>
  );
}

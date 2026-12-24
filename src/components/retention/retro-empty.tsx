import Link from 'next/link';
import { buildRetroHref, type RetroPeriod } from '@/lib/domain/retention';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

interface RetroEmptyProps {
  mode: 'personal' | 'group';
  basePath: string;
  groupId?: string;
  period: RetroPeriod;
  periodLabel: string;
  isCurrent: boolean;
  locale: Locale;
}

function getEmptyMessage(
  period: RetroPeriod,
  periodLabel: string,
  isCurrent: boolean,
  locale: Locale,
  t: ReturnType<typeof getTranslator<'retrospective'>>,
): string {
  const labelForSentence =
    period === 'mes' && locale === 'pt-BR'
      ? periodLabel.charAt(0).toLowerCase() + periodLabel.slice(1)
      : periodLabel;

  switch (period) {
    case 'semana':
      return isCurrent
        ? t('emptySemanaCurrent')
        : t('emptySemanaRange', { period: labelForSentence });
    case 'mes':
      return t('emptyMes', { period: labelForSentence });
    case 'ano':
      return t('emptyAno', { period: labelForSentence });
    case 'tudo':
      return t('emptyTudo');
  }
}

export function RetroEmpty({
  mode,
  basePath,
  groupId,
  period,
  periodLabel,
  isCurrent,
  locale,
}: RetroEmptyProps) {
  const t = getTranslator(locale, 'retrospective');
  const message = getEmptyMessage(period, periodLabel, isCurrent, locale, t);

  return (
    <section data-testid="retro-empty" className="space-y-4 py-6">
      <p className="max-w-[58ch] text-sub text-papel/90">{message}</p>

      <div>
        {isCurrent ? (
          <Link
            href={mode === 'group' && groupId ? `/buscar?grupo=${groupId}` : '/buscar'}
            className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90"
          >
            {mode === 'group' ? t('emptyCtaGroup') : t('emptyCtaPersonal')}
          </Link>
        ) : (
          <Link
            href={buildRetroHref(basePath, { period })}
            className="inline-flex min-h-11 items-center justify-center rounded-control border border-borda-controle bg-capa px-4 py-2.5 text-body font-semibold text-papel transition-colors hover:border-papel hover:bg-linha"
          >
            {t('backToCurrentPeriod')}
          </Link>
        )}
      </div>
    </section>
  );
}

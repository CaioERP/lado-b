import type { ReactNode } from 'react';
import type { RetroPeriod } from '@/lib/domain/retention';
import { formatAverageScore } from '@/lib/domain/score';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

interface RetroSummarySentenceProps {
  mode: 'personal' | 'group';
  period: RetroPeriod;
  periodLabel: string;
  isCurrent: boolean;
  reviewCount: number;
  averageScore: number | null;
  locale: Locale;
}

function formatPeriodForSentence(period: RetroPeriod, periodLabel: string, locale: Locale): string {
  if (period === 'mes' && locale === 'pt-BR') {
    return periodLabel.charAt(0).toLowerCase() + periodLabel.slice(1);
  }
  return periodLabel;
}

function renderMarkedSentence(template: string, avgClassName: string): ReactNode[] {
  const parts = template.split(/(<count>.*?<\/count>|<avg>.*?<\/avg>)/g);
  return parts.map((part, index) => {
    if (part.startsWith('<count>') && part.endsWith('</count>')) {
      return (
        <strong key={index} className="font-semibold tabular-nums text-papel">
          {part.slice('<count>'.length, -'</count>'.length)}
        </strong>
      );
    }
    if (part.startsWith('<avg>') && part.endsWith('</avg>')) {
      return (
        <strong key={index} className={avgClassName}>
          {part.slice('<avg>'.length, -'</avg>'.length)}
        </strong>
      );
    }
    return part;
  });
}

export function RetroSummarySentence({
  mode,
  period,
  periodLabel,
  isCurrent,
  reviewCount,
  averageScore,
  locale,
}: RetroSummarySentenceProps) {
  const t = getTranslator(locale, 'retrospective');
  const avg = formatAverageScore(averageScore);
  const sentencePeriod = formatPeriodForSentence(period, periodLabel, locale);

  let template: string;
  if (mode === 'personal') {
    switch (period) {
      case 'semana':
        template = isCurrent
          ? t('summaryPersonalSemanaCurrent', { count: reviewCount, avg })
          : t('summaryPersonalSemanaRange', { count: reviewCount, period: sentencePeriod, avg });
        break;
      case 'mes':
        template = t('summaryPersonalMes', { count: reviewCount, period: sentencePeriod, avg });
        break;
      case 'ano':
        template = t('summaryPersonalAno', { count: reviewCount, period: sentencePeriod, avg });
        break;
      case 'tudo':
        template = t('summaryPersonalTudo', { count: reviewCount, avg });
        break;
    }
  } else {
    switch (period) {
      case 'semana':
        template = isCurrent
          ? t('summaryGroupSemanaCurrent', { count: reviewCount, avg })
          : t('summaryGroupSemanaRange', { count: reviewCount, period: sentencePeriod, avg });
        break;
      case 'mes':
        template = t('summaryGroupMes', { count: reviewCount, period: sentencePeriod, avg });
        break;
      case 'ano':
        template = t('summaryGroupAno', { count: reviewCount, period: sentencePeriod, avg });
        break;
      case 'tudo':
        template = t('summaryGroupTudo', { count: reviewCount, avg });
        break;
    }
  }

  const avgClassName =
    mode === 'personal'
      ? 'font-semibold tabular-nums text-agulha'
      : 'font-semibold tabular-nums text-papel';

  return (
    <p data-testid="retro-summary-sentence" className="text-sub font-normal text-papel/90">
      {renderMarkedSentence(template, avgClassName)}
    </p>
  );
}

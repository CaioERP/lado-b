import Link from 'next/link';
import { Surface } from '@/components/ui/surface';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

interface GroupFirstStepsProps {
  groupId: string;
  memberCount: number;
  roundsEnabled: boolean;
  locale: Locale;
}

const PRIMARY_CTA_CLASS =
  'inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90 active:bg-agulha/80';
const NEUTRAL_CTA_CLASS =
  'inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-vinil px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha';

/**
 * Onboarding checklist shown on the Rounds tab to group managers before the first round exists.
 * Only the first unfinished step uses the lime (Agulha) action; completed steps show text only.
 */
export function GroupFirstSteps({
  groupId,
  memberCount,
  roundsEnabled,
  locale,
}: GroupFirstStepsProps) {
  const t = getTranslator(locale, 'groups');

  const steps = [
    {
      key: 'invite',
      title: t('firstStepInviteTitle'),
      description: t('firstStepInviteDesc'),
      href: `/grupos/${groupId}/configuracoes#convites`,
      cta: t('firstStepInviteCta'),
      done: memberCount >= 2,
    },
    {
      key: 'rounds',
      title: t('firstStepRoundsTitle'),
      description: t('firstStepRoundsDesc'),
      href: `/grupos/${groupId}/configuracoes#rodadas`,
      cta: t('firstStepRoundsCta'),
      done: roundsEnabled,
    },
  ] as const;

  const firstPendingIndex = steps.findIndex((step) => !step.done);

  return (
    <Surface
      as="section"
      aria-labelledby="group-first-steps-heading"
      padding="md"
      data-testid="group-first-steps"
      className="space-y-4"
    >
      <h2 id="group-first-steps-heading" className="display-condensed text-title text-papel">
        {t('firstStepsHeading')}
      </h2>

      <ol className="space-y-4">
        {steps.map((step, index) => (
          <li key={step.key} className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-cover border border-linha bg-vinil text-caption font-semibold tabular-nums text-encarte"
            >
              {index + 1}
            </span>

            <div className="min-w-0 flex-1 space-y-2.5">
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                  <p className="text-body font-semibold text-papel">{step.title}</p>
                  {step.done ? (
                    <span className="text-caption font-semibold text-encarte">
                      {t('firstStepDone')}
                    </span>
                  ) : null}
                </div>
                <p className="max-w-[54ch] text-caption text-encarte">{step.description}</p>
              </div>

              {!step.done ? (
                <div>
                  <Link
                    href={step.href}
                    className={index === firstPendingIndex ? PRIMARY_CTA_CLASS : NEUTRAL_CTA_CLASS}
                  >
                    {step.cta}
                  </Link>
                </div>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
    </Surface>
  );
}

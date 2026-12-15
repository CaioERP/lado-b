'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Surface } from '@/components/ui/surface';
import {
  clampTourStep,
  formatTourStepIndicator,
  getNextTourStep,
  getPreviousTourStep,
  getTourStep,
  getTourSteps,
  isFirstTourStep,
  isLastTourStep,
} from '@/lib/domain/tour';
import { useLocale, useTranslations } from '@/lib/i18n/client';
import { TourIllustration } from '@/components/marketing/tour-illustrations';

interface TourStepsProps {
  nextPath: string;
}

export function TourSteps({ nextPath }: TourStepsProps) {
  const locale = useLocale();
  const t = useTranslations('tour');
  const [stepIndex, setStepIndex] = useState(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const hasNavigatedRef = useRef(false);

  const steps = getTourSteps(locale);
  const currentStep = getTourStep(stepIndex, locale);
  const isFirst = isFirstTourStep(stepIndex, steps.length);
  const isLast = isLastTourStep(stepIndex, steps.length);
  const stepIndicator = formatTourStepIndicator(stepIndex, steps.length, locale);

  useEffect(() => {
    if (!hasNavigatedRef.current) {
      return;
    }
    headingRef.current?.focus();
  }, [stepIndex]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (event.key === 'ArrowRight') {
        event.preventDefault();
        setStepIndex((prev) => {
          const next = getNextTourStep(prev);
          if (next !== prev) {
            hasNavigatedRef.current = true;
          }
          return next;
        });
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setStepIndex((prev) => {
          const next = getPreviousTourStep(prev);
          if (next !== prev) {
            hasNavigatedRef.current = true;
          }
          return next;
        });
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  function goToStep(targetIndex: number) {
    const clamped = clampTourStep(targetIndex);
    if (clamped === stepIndex) {
      return;
    }
    hasNavigatedRef.current = true;
    setStepIndex(clamped);
  }

  return (
    <Surface as="section" padding="lg" aria-labelledby="tour-step-heading" className="space-y-6">
      {/* Step progress: count + clickable dots. Changing step moves focus to the heading, which
          is what screen readers announce, so there is no separate live region. */}
      <div className="flex items-center justify-between gap-2">
        <p className="text-caption font-semibold tabular-nums text-encarte">
          <span className="sr-only">{t('stepPrefixSr')}</span>
          {stepIndicator}
        </p>

        <nav aria-label={t('stepsNavAria')} className="flex items-center">
          {steps.map((step, index) => {
            const active = index === stepIndex;
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => goToStep(index)}
                aria-label={t('goToStepAria', { step: index + 1, title: step.title })}
                aria-current={active ? 'step' : undefined}
                className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-pill motion-safe:transition-colors hover:bg-vinil/50"
              >
                <span
                  aria-hidden="true"
                  className={[
                    'block h-2 rounded-pill motion-safe:transition-all',
                    active ? 'w-6 bg-agulha' : 'w-2 bg-borda-controle',
                  ].join(' ')}
                />
              </button>
            );
          })}
        </nav>
      </div>

      {/* Decorative visual crafted with app tokens */}
      <div aria-hidden="true" className="rounded-control border border-linha bg-vinil p-4">
        <TourIllustration stepId={currentStep.id} />
      </div>

      {/* Step copy */}
      <div className="space-y-2.5">
        <h2
          id="tour-step-heading"
          ref={headingRef}
          tabIndex={-1}
          className="display-condensed text-title text-papel focus:outline-none"
        >
          {currentStep.title}
        </h2>
        <p className="max-w-[44ch] text-body text-encarte">{currentStep.body}</p>
      </div>

      {/* Step navigation */}
      <div className="flex items-center justify-between gap-3 pt-2">
        <Button
          type="button"
          variant="secondary"
          onClick={() => goToStep(getPreviousTourStep(stepIndex))}
          disabled={isFirst}
        >
          {t('back')}
        </Button>

        {isLast ? (
          <Link
            href={nextPath}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-control bg-agulha px-5 py-2.5 text-body font-semibold leading-none text-vinil motion-safe:transition-colors hover:bg-agulha/90 active:bg-agulha/80"
          >
            {t('start')}
          </Link>
        ) : (
          <Button
            type="button"
            variant="primary"
            onClick={() => goToStep(getNextTourStep(stepIndex))}
          >
            {t('next')}
          </Button>
        )}
      </div>
    </Surface>
  );
}

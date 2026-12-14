'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Surface } from '@/components/ui/surface';
import {
  clampTourStep,
  formatTourStepAriaLabel,
  formatTourStepIndicator,
  getNextTourStep,
  getPreviousTourStep,
  getTourStep,
  isFirstTourStep,
  isLastTourStep,
  TOUR_STEPS,
} from '@/lib/domain/tour';
import { TourIllustration } from './tour-illustrations';

interface TourStepsProps {
  nextPath: string;
}

export function TourSteps({ nextPath }: TourStepsProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const hasNavigatedRef = useRef(false);

  const currentStep = getTourStep(stepIndex);
  const isFirst = isFirstTourStep(stepIndex);
  const isLast = isLastTourStep(stepIndex);
  const stepIndicator = formatTourStepIndicator(stepIndex);
  const stepAriaLabel = formatTourStepAriaLabel(stepIndex);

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
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {stepAriaLabel}: {currentStep.title}
      </p>

      {/* Step progress: count + clickable dots */}
      <div
        role="group"
        aria-label={stepAriaLabel}
        className="flex items-center justify-between gap-2"
      >
        <p className="text-caption font-semibold tabular-nums text-encarte">
          <span className="sr-only">Passo </span>
          {stepIndicator}
        </p>

        <nav aria-label="Passos do tutorial" className="flex items-center">
          {TOUR_STEPS.map((step, index) => {
            const active = index === stepIndex;
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => goToStep(index)}
                aria-label={`Ir para o passo ${index + 1}: ${step.title}`}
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
          Voltar
        </Button>

        {isLast ? (
          <Link
            href={nextPath}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-control bg-agulha px-5 py-2.5 text-body font-semibold leading-none text-vinil motion-safe:transition-colors hover:bg-agulha/90 active:bg-agulha/80"
          >
            Começar
          </Link>
        ) : (
          <Button
            type="button"
            variant="primary"
            onClick={() => goToStep(getNextTourStep(stepIndex))}
          >
            Próximo
          </Button>
        )}
      </div>
    </Surface>
  );
}

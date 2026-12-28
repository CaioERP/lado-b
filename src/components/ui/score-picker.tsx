'use client';

import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import {
  integerScoreForKey,
  MAX_SCORE,
  MIN_SCORE,
  scorePickerState,
  stepScore,
} from '@/lib/domain/score';

const SCORE_INTEGERS = Array.from(
  { length: MAX_SCORE - MIN_SCORE + 1 },
  (_, index) => MIN_SCORE + index,
);

export interface ScorePickerLabels {
  group: string;
  option: (value: number) => string;
  decrease: string;
  increase: string;
}

export interface ScorePickerProps {
  value: number | null;
  onChange: (next: number) => void;
  variant: 'sheet' | 'track';
  /** Use 6 columns (for the narrow desktop right rail); defaults to 11 columns. */
  compact?: boolean;
  /** Sets aria-busy on the radiogroup while an instant save is in flight. */
  busy?: boolean;
  labels: ScorePickerLabels;
  /** Content placed between −0.5 and +0.5 on `sheet`, or after them on `track`. */
  stepRowContent?: ReactNode;
}

const TRACK_STEP_BUTTON_CLASS =
  'inline-flex min-h-11 cursor-pointer items-center justify-center rounded-control border border-borda-controle bg-vinil px-3 text-caption font-semibold tabular-nums text-papel transition-colors hover:bg-linha/60 disabled:cursor-not-allowed disabled:opacity-50';

/**
 * Shared 0–10 integer radiogroup with ±0.5 half-step controls and roving tabindex.
 */
export function ScorePicker({
  value,
  onChange,
  variant,
  compact = false,
  busy = false,
  labels,
  stepRowContent,
}: ScorePickerProps) {
  const radioRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const { activeInteger, hasHalfStep, tabbableInteger, canDecrease, canIncrease } =
    scorePickerState(value);

  function handleRadioKeyDown(event: KeyboardEvent<HTMLButtonElement>, cellValue: number) {
    const nextValue = integerScoreForKey(event.key, cellValue);
    if (nextValue === null) {
      return;
    }

    event.preventDefault();
    // Keys that land where the score already is only move focus: on a track row
    // every onChange is a save, so a no-op key must not write anything.
    const isNoop = nextValue === value || (value === null && nextValue === cellValue);
    if (!isNoop) {
      onChange(nextValue);
    }
    radioRefs.current[nextValue]?.focus();
  }

  function handleStep(deltaSteps: number) {
    if (value === null) {
      return;
    }
    onChange(stepScore(value, deltaSteps));
  }

  return (
    <div className={variant === 'sheet' ? 'space-y-2.5' : 'space-y-2'}>
      <div
        role="radiogroup"
        aria-label={labels.group}
        aria-busy={busy || undefined}
        className={compact ? 'grid grid-cols-6 gap-1' : 'grid grid-cols-11 gap-0.5 sm:gap-1'}
      >
        {SCORE_INTEGERS.map((cellValue) => {
          const isActiveBase = activeInteger === cellValue;
          const isExact = isActiveBase && !hasHalfStep;
          const isHalfBase = isActiveBase && hasHalfStep;
          const isTabbable = tabbableInteger === cellValue;

          return (
            <button
              key={cellValue}
              ref={(node) => {
                radioRefs.current[cellValue] = node;
              }}
              type="button"
              role="radio"
              aria-checked={isActiveBase}
              aria-label={labels.option(cellValue)}
              tabIndex={isTabbable ? 0 : -1}
              onClick={() => onChange(cellValue)}
              onKeyDown={(event) => handleRadioKeyDown(event, cellValue)}
              className={[
                'display-condensed flex min-h-11 w-full cursor-pointer items-center justify-center rounded-control border text-caption transition-colors sm:text-body',
                isExact
                  ? 'border-agulha bg-agulha text-vinil'
                  : isHalfBase
                    ? 'border-agulha bg-vinil text-agulha ring-1 ring-agulha/60'
                    : 'border-borda-controle bg-vinil text-papel hover:border-papel/70 hover:bg-linha/50',
              ].join(' ')}
            >
              {cellValue}
            </button>
          );
        })}
      </div>

      {variant === 'sheet' ? (
        <div className="flex items-center justify-between gap-2.5">
          <Button
            type="button"
            variant="secondary"
            aria-label={labels.decrease}
            disabled={!canDecrease}
            onClick={() => handleStep(-1)}
            className="px-4 tabular-nums"
          >
            −0.5
          </Button>

          {stepRowContent}

          <Button
            type="button"
            variant="secondary"
            aria-label={labels.increase}
            disabled={!canIncrease}
            onClick={() => handleStep(1)}
            className="px-4 tabular-nums"
          >
            +0.5
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!canDecrease}
              aria-label={labels.decrease}
              onClick={() => handleStep(-1)}
              className={TRACK_STEP_BUTTON_CLASS}
            >
              −0.5
            </button>
            <button
              type="button"
              disabled={!canIncrease}
              aria-label={labels.increase}
              onClick={() => handleStep(1)}
              className={TRACK_STEP_BUTTON_CLASS}
            >
              +0.5
            </button>
          </div>

          {stepRowContent}
        </div>
      )}
    </div>
  );
}

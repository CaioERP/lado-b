'use client';

import { useState } from 'react';
import { Sheet } from '@/components/ui/sheet';

interface RoundHelpButtonProps {
  /** Accessible name of the "?" button. */
  label: string;
  title: string;
  body: string;
  className?: string;
}

/** "?" button on the group's round card that opens "Como funciona a rodada" in a sheet. */
export function RoundHelpButton({ label, title, body, className = '' }: RoundHelpButtonProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        aria-label={label}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className={[
          'inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-control text-encarte transition-colors hover:text-papel',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <span
          aria-hidden="true"
          className="inline-flex h-6 w-6 items-center justify-center rounded-pill border border-borda-controle text-caption font-semibold leading-none"
        >
          ?
        </span>
      </button>

      <Sheet open={open} onClose={() => setOpen(false)} title={title}>
        <p className="max-w-[58ch] text-body text-encarte">{body}</p>
      </Sheet>
    </>
  );
}

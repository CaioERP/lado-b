import Link from 'next/link';
import type { HTMLAttributes, ReactNode } from 'react';

export type ListProps = HTMLAttributes<HTMLUListElement>;

export function List({ className = '', ...props }: ListProps) {
  return (
    <ul className={['divide-y divide-linha', className].filter(Boolean).join(' ')} {...props} />
  );
}

export interface ListRowProps {
  href?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  children: ReactNode;
  className?: string;
}

function ChevronRightIcon() {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      className="shrink-0 text-encarte transition-transform group-hover:translate-x-0.5"
    >
      <path
        d="M6 3.5L10.5 8L6 12.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ListRow({ href, leading, trailing, children, className = '' }: ListRowProps) {
  const rowContent = (
    <>
      {leading ? <div className="shrink-0">{leading}</div> : null}
      <div className="min-w-0 flex-1">{children}</div>
      {trailing ? <div className="shrink-0">{trailing}</div> : null}
      {href ? <ChevronRightIcon /> : null}
    </>
  );

  const sharedClasses = ['flex min-h-11 w-full items-center gap-3 py-3', className]
    .filter(Boolean)
    .join(' ');

  if (href) {
    return (
      <li>
        <Link
          href={href}
          className={`${sharedClasses} group -mx-2 rounded-control px-2 transition-colors hover:bg-capa/70 active:bg-capa`}
        >
          {rowContent}
        </Link>
      </li>
    );
  }

  return (
    <li>
      <div className={sharedClasses}>{rowContent}</div>
    </li>
  );
}

'use client';

import { useEffect, useState, type MouseEvent } from 'react';

export interface SectionNavItem {
  id: string;
  label: string;
}

/** The first listed section that is on screen (below the sticky bars); the first one by default. */
function useActiveSection(ids: readonly string[]): string | null {
  const [active, setActive] = useState<string | null>(null);
  const key = ids.join('|');

  useEffect(() => {
    const list = key ? key.split('|') : [];
    const elements = list
      .map((id) => document.getElementById(id))
      .filter((element): element is HTMLElement => element !== null);
    if (elements.length === 0 || typeof IntersectionObserver === 'undefined') {
      return;
    }

    const visible = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            visible.add(entry.target.id);
          } else {
            visible.delete(entry.target.id);
          }
        }
        const first = list.find((id) => visible.has(id));
        if (first) {
          setActive(first);
        }
      },
      { rootMargin: '-120px 0px -55% 0px', threshold: 0 },
    );
    for (const element of elements) {
      observer.observe(element);
    }

    return () => observer.disconnect();
  }, [key]);

  return active ?? ids[0] ?? null;
}

/** Smooth scroll to a section, instant with `prefers-reduced-motion`. Falls back to the link. */
function handleJump(
  event: MouseEvent<HTMLAnchorElement>,
  id: string,
  onJump: (id: string) => void,
) {
  const target = document.getElementById(id);
  if (!target) {
    return;
  }
  event.preventDefault();
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  window.history.replaceState(null, '', `#${id}`);
  onJump(id);
}

interface ProfileSectionChipsProps {
  items: readonly SectionNavItem[];
  ariaLabel: string;
  /** Visitors have no right rail, so their chips stay on desktop too. */
  alwaysVisible?: boolean;
}

/** Phone and tablet: "Ir para" chips stuck under the app header. Hidden on desktop (xl+). */
export function ProfileSectionChips({
  items,
  ariaLabel,
  alwaysVisible = false,
}: ProfileSectionChipsProps) {
  const detected = useActiveSection(items.map((item) => item.id));
  const [clicked, setClicked] = useState<string | null>(null);
  const active = clicked ?? detected;

  if (items.length === 0) {
    return null;
  }

  return (
    <nav
      aria-label={ariaLabel}
      data-testid="profile-section-chips"
      className={[
        'sticky top-[69px] z-10 -mx-5 border-b border-linha bg-vinil/95 px-5 backdrop-blur-sm lg:top-0 lg:mx-0 lg:px-0',
        alwaysVisible ? '' : 'xl:hidden',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <ul className="flex gap-2 overflow-x-auto py-2 [scrollbar-width:none]">
        {items.map((item) => {
          const isActive = active === item.id;
          return (
            <li key={item.id} className="shrink-0">
              <a
                href={`#${item.id}`}
                aria-current={isActive ? 'location' : undefined}
                onClick={(event) => handleJump(event, item.id, setClicked)}
                className={[
                  'inline-flex min-h-11 items-center rounded-pill border px-4 text-caption font-semibold transition-colors',
                  isActive
                    ? 'border-papel bg-capa text-papel'
                    : 'border-linha text-encarte hover:text-papel',
                ].join(' ')}
              >
                {item.label}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

interface ProfileSectionIndexProps {
  items: readonly SectionNavItem[];
  heading: string;
}

/** Desktop right rail: "Nesta página", marking the section that is on screen. */
export function ProfileSectionIndex({ items, heading }: ProfileSectionIndexProps) {
  const detected = useActiveSection(items.map((item) => item.id));
  const [clicked, setClicked] = useState<string | null>(null);
  const active = clicked ?? detected;

  if (items.length === 0) {
    return null;
  }

  return (
    <nav aria-label={heading} data-testid="profile-section-index" className="space-y-1">
      <p aria-hidden="true" className="px-3 pb-1 text-caption text-encarte">
        {heading}
      </p>
      <ul className="space-y-0.5">
        {items.map((item) => {
          const isActive = active === item.id;
          return (
            <li key={item.id}>
              <a
                href={`#${item.id}`}
                aria-current={isActive ? 'location' : undefined}
                onClick={(event) => handleJump(event, item.id, setClicked)}
                className={[
                  'flex min-h-11 items-center gap-2.5 rounded-control px-3 text-caption font-semibold transition-colors',
                  isActive ? 'bg-capa text-papel' : 'text-encarte hover:text-papel',
                ].join(' ')}
              >
                <span
                  aria-hidden="true"
                  className={['h-1.5 w-1.5 rounded-pill', isActive ? 'bg-papel' : 'bg-linha'].join(
                    ' ',
                  )}
                />
                {item.label}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

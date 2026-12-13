interface WordmarkProps {
  size?: 'sm' | 'lg';
}

export function Wordmark({ size = 'lg' }: WordmarkProps) {
  const isLarge = size === 'lg';

  return (
    <span
      className={[
        'inline-flex items-center gap-1.5 font-display font-bold tracking-tight text-text select-none',
        isLarge ? 'text-3xl' : 'text-xl',
      ].join(' ')}
    >
      <span>Lado</span>
      <span
        className={[
          'inline-flex items-center justify-center rounded-lg bg-accent font-display font-bold text-on-accent leading-none',
          isLarge ? 'h-9 w-9 text-2xl' : 'h-7 w-7 text-base',
        ].join(' ')}
      >
        B
      </span>
    </span>
  );
}

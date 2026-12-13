interface WordmarkProps {
  size?: 'sm' | 'lg';
}

export function Wordmark({ size = 'lg' }: WordmarkProps) {
  const isLarge = size === 'lg';

  return (
    <span
      className={[
        'display-condensed inline-flex items-center gap-1.5 text-papel select-none',
        isLarge ? 'text-headline' : 'text-sub',
      ].join(' ')}
    >
      <span>Lado</span>{' '}
      <span
        className={[
          'inline-flex items-center justify-center rounded-cover bg-agulha text-vinil leading-none',
          isLarge ? 'h-8 w-8 text-title' : 'h-6 w-6 text-body',
        ].join(' ')}
      >
        B
      </span>
    </span>
  );
}

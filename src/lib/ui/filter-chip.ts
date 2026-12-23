/**
 * Shared outline filter/sort chip styling used by Fila, Descobrir and Em alta.
 * Active state uses Papel border/text (never Agulha, reserving lime for primary actions).
 */
export function filterChipClasses(active: boolean, className = ''): string {
  return [
    'inline-flex min-h-11 cursor-pointer items-center rounded-pill border px-4 py-2 text-caption tabular-nums transition-colors',
    active
      ? 'border-papel bg-papel/15 font-semibold text-papel'
      : 'border-borda-controle bg-vinil text-encarte hover:border-encarte hover:text-papel',
    className,
  ]
    .filter(Boolean)
    .join(' ');
}

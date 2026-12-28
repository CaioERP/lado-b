'use client';

import { useEffect } from 'react';

export default function RailError({
  error,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return null;
}

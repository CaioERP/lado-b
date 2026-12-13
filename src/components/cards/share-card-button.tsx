'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';

interface ShareCardButtonProps {
  cardUrl: string;
  filename: string;
  shareTitle: string;
  shareText: string;
  label?: string;
  variant?: 'primary' | 'secondary' | 'ghost';
}

export function ShareCardButton({
  cardUrl,
  filename,
  shareTitle,
  shareText,
  label = 'Compartilhar',
  variant = 'secondary',
}: ShareCardButtonProps) {
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleShare() {
    setLoading(true);
    setStatus(null);
    setError(null);

    try {
      const response = await fetch(cardUrl, { credentials: 'same-origin' });
      if (!response.ok) {
        setError('Não foi possível gerar a imagem agora. Tente novamente.');
        return;
      }

      const blob = await response.blob();
      const file = new File([blob], filename, { type: 'image/png' });

      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        try {
          await navigator.share({
            files: [file],
            title: shareTitle,
            text: shareText,
          });
          setStatus('Imagem compartilhada');
          return;
        } catch (shareErr) {
          if (shareErr instanceof Error && shareErr.name === 'AbortError') {
            return;
          }
          // Fall through to direct download when Web Share fails.
        }
      }

      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      setStatus('Imagem baixada');
    } catch {
      setError('Não foi possível baixar a imagem agora. Tente novamente.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="inline-flex flex-wrap items-center gap-2">
      <Button type="button" variant={variant} loading={loading} onClick={handleShare}>
        {label}
      </Button>
      {status ? (
        <span role="status" aria-live="polite" className="text-caption font-semibold text-agulha">
          {status}
        </span>
      ) : null}
      {error ? (
        <span role="alert" className="text-caption text-atrito">
          {error}
        </span>
      ) : null}
    </div>
  );
}

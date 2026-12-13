'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { Surface } from '@/components/ui/surface';
import {
  updateProfileVisibilityAction,
  updateTopAlbumsModeAction,
} from '@/lib/actions/profile';
import type { TopAlbumsMode } from '@/lib/domain/top-albums';

interface ProfileSettingsSectionProps {
  username: string;
  initialTopAlbumsMode: TopAlbumsMode;
  initialIsPublic: boolean;
  manualTopAlbumsCount: number;
}

interface FeedbackMessage {
  kind: 'error' | 'success';
  message: string;
}

export function ProfileSettingsSection({
  username,
  initialTopAlbumsMode,
  initialIsPublic,
  manualTopAlbumsCount,
}: ProfileSettingsSectionProps) {
  const [topAlbumsMode, setTopAlbumsMode] = useState<TopAlbumsMode>(initialTopAlbumsMode);
  const [modeFeedback, setModeFeedback] = useState<FeedbackMessage | null>(null);
  const [modePending, startModeTransition] = useTransition();

  const [isPublic, setIsPublic] = useState<boolean>(initialIsPublic);
  const [visibilityFeedback, setVisibilityFeedback] = useState<FeedbackMessage | null>(null);
  const [visibilityPending, startVisibilityTransition] = useTransition();

  function handleTopAlbumsModeChange(nextMode: TopAlbumsMode) {
    if (nextMode === topAlbumsMode || modePending) {
      return;
    }

    const previousMode = topAlbumsMode;
    setTopAlbumsMode(nextMode);
    setModeFeedback(null);

    startModeTransition(async () => {
      try {
        const result = await updateTopAlbumsModeAction(nextMode);
        if (!result.ok) {
          setTopAlbumsMode(previousMode);
          setModeFeedback({ kind: 'error', message: result.error });
          return;
        }

        setTopAlbumsMode(result.mode);
        setModeFeedback({
          kind: 'success',
          message:
            result.mode === 'auto'
              ? 'Seu perfil agora mostra suas maiores notas.'
              : 'Seu perfil agora mostra os 4 discos que você escolher.',
        });
      } catch {
        setTopAlbumsMode(previousMode);
        setModeFeedback({
          kind: 'error',
          message: 'Não foi possível salvar a preferência do Top 4 agora. Tente novamente.',
        });
      }
    });
  }

  function handleVisibilityChange(nextIsPublic: boolean) {
    if (visibilityPending) {
      return;
    }

    const previousIsPublic = isPublic;
    setIsPublic(nextIsPublic);
    setVisibilityFeedback(null);

    startVisibilityTransition(async () => {
      try {
        const result = await updateProfileVisibilityAction(nextIsPublic);
        if (!result.ok) {
          setIsPublic(previousIsPublic);
          setVisibilityFeedback({ kind: 'error', message: result.error });
          return;
        }

        setIsPublic(result.isPublic);
        setVisibilityFeedback({
          kind: 'success',
          message: result.isPublic
            ? 'Seu perfil agora está público.'
            : 'Seu perfil agora aparece apenas para quem tem conta no Lado B.',
        });
      } catch {
        setIsPublic(previousIsPublic);
        setVisibilityFeedback({
          kind: 'error',
          message: 'Não foi possível salvar a visibilidade agora. Tente novamente.',
        });
      }
    });
  }

  return (
    <Surface as="section" padding="lg" className="space-y-8">
      {/* Top 4 display mode */}
      <fieldset id="top-albums-mode" className="scroll-mt-20 space-y-3">
        <legend className="text-sub font-semibold text-papel">O que aparece no seu Top 4</legend>

        <div className="space-y-2.5">
          {/* Option 1: auto */}
          <div
            className={[
              'relative flex min-h-11 items-start gap-3 rounded-control border bg-vinil p-3.5 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-agulha',
              topAlbumsMode === 'auto'
                ? 'border-agulha/70'
                : 'border-borda-controle hover:border-encarte',
              modePending ? 'opacity-70' : '',
            ].join(' ')}
          >
            <input
              id="top-albums-mode-auto"
              type="radio"
              name="top_albums_mode"
              value="auto"
              checked={topAlbumsMode === 'auto'}
              disabled={modePending}
              onChange={() => handleTopAlbumsModeChange('auto')}
              aria-describedby="top-albums-mode-auto-hint"
              className="relative z-10 mt-1 h-4 w-4 shrink-0 cursor-pointer accent-agulha focus:outline-none disabled:cursor-not-allowed"
            />
            <div className="min-w-0 flex-1">
              <label
                htmlFor="top-albums-mode-auto"
                className="block cursor-pointer text-body font-semibold text-papel after:absolute after:inset-0"
              >
                Minhas maiores notas
              </label>
              <p id="top-albums-mode-auto-hint" className="mt-0.5 text-caption text-encarte">
                Mostra automaticamente os 4 discos com as maiores notas que você deu.
              </p>
            </div>
          </div>

          {/* Option 2: manual */}
          <div
            className={[
              'relative flex min-h-11 items-start gap-3 rounded-control border bg-vinil p-3.5 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-agulha',
              topAlbumsMode === 'manual'
                ? 'border-agulha/70'
                : 'border-borda-controle hover:border-encarte',
              modePending ? 'opacity-70' : '',
            ].join(' ')}
          >
            <input
              id="top-albums-mode-manual"
              type="radio"
              name="top_albums_mode"
              value="manual"
              checked={topAlbumsMode === 'manual'}
              disabled={modePending}
              onChange={() => handleTopAlbumsModeChange('manual')}
              aria-describedby="top-albums-mode-manual-hint"
              className="relative z-10 mt-1 h-4 w-4 shrink-0 cursor-pointer accent-agulha focus:outline-none disabled:cursor-not-allowed"
            />
            <div className="min-w-0 flex-1">
              <label
                htmlFor="top-albums-mode-manual"
                className="block cursor-pointer text-body font-semibold text-papel after:absolute after:inset-0"
              >
                4 discos que eu escolho
              </label>
              <p id="top-albums-mode-manual-hint" className="mt-0.5 text-caption text-encarte">
                {manualTopAlbumsCount > 0
                  ? `Exibe os discos que você fixou manualmente (${manualTopAlbumsCount} de 4 escolhidos).`
                  : 'Você escolhe até 4 discos avaliados para destacar no seu perfil.'}
              </p>
            </div>
          </div>
        </div>

        {topAlbumsMode === 'manual' && manualTopAlbumsCount === 0 ? (
          <p className="text-caption text-encarte">
            Você ainda não escolheu nenhum disco. Abra um disco avaliado no{' '}
            <Link
              href={`/u/${username}`}
              className="font-semibold text-papel underline decoration-linha underline-offset-4 transition-colors hover:text-agulha hover:decoration-agulha"
            >
              seu perfil
            </Link>{' '}
            e clique em &ldquo;Fixar no Top 4&rdquo;.
          </p>
        ) : null}

        {modeFeedback ? (
          <p
            role={modeFeedback.kind === 'error' ? 'alert' : 'status'}
            className={[
              'text-caption',
              modeFeedback.kind === 'error' ? 'text-atrito' : 'text-papel',
            ].join(' ')}
          >
            {modeFeedback.message}
          </p>
        ) : null}
      </fieldset>

      {/* Public profile toggle */}
      <div className="space-y-3 border-t border-linha pt-6">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <label
              id="profile-is-public-label"
              htmlFor="profile-is-public"
              className="block cursor-pointer text-body font-semibold text-papel"
            >
              Perfil público
            </label>
            <p id="profile-is-public-hint" className="max-w-[58ch] text-caption text-encarte">
              Quando ativado, qualquer pessoa com o link (e buscadores) pode ver seu perfil e suas
              avaliações. Reviews de rodadas às cegas abertas e seus grupos nunca aparecem para
              visitantes.
            </p>
          </div>

          <div className="relative inline-flex min-h-11 min-w-12 shrink-0 items-center justify-end">
            <input
              id="profile-is-public"
              type="checkbox"
              role="switch"
              checked={isPublic}
              disabled={visibilityPending}
              onChange={(event) => handleVisibilityChange(event.target.checked)}
              aria-labelledby="profile-is-public-label"
              aria-describedby="profile-is-public-hint"
              className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
            />
            <span
              aria-hidden="true"
              className={[
                'pointer-events-none inline-flex h-7 w-12 items-center rounded-pill border transition-colors motion-reduce:transition-none peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-agulha peer-disabled:opacity-50',
                isPublic ? 'border-agulha bg-agulha' : 'border-borda-controle bg-vinil',
              ].join(' ')}
            >
              <span
                className={[
                  'inline-block h-5 w-5 rounded-pill transition-transform motion-reduce:transition-none',
                  isPublic ? 'translate-x-6 bg-vinil' : 'translate-x-1 bg-encarte',
                ].join(' ')}
              />
            </span>
          </div>
        </div>

        {visibilityFeedback ? (
          <p
            role={visibilityFeedback.kind === 'error' ? 'alert' : 'status'}
            className={[
              'text-caption',
              visibilityFeedback.kind === 'error' ? 'text-atrito' : 'text-papel',
            ].join(' ')}
          >
            {visibilityFeedback.message}
          </p>
        ) : null}
      </div>
    </Surface>
  );
}

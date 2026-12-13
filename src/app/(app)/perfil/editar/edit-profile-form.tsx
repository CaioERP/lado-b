'use client';

import Link from 'next/link';
import { useActionState, useRef, useState, type ChangeEvent } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Surface } from '@/components/ui/surface';
import {
  removeAvatarAction,
  updateAvatarUrlAction,
  updateProfileAction,
  type EditProfileActionState,
} from '@/lib/actions/profile';
import { AVATAR_COLORS, type AvatarColor } from '@/lib/design/tokens';
import { BIO_MAX_LENGTH, DISPLAY_NAME_MAX_LENGTH } from '@/lib/domain/profile';
import { normalizeUsername, USERNAME_MAX_LENGTH, validateUsername } from '@/lib/domain/username';
import { createClient } from '@/lib/supabase/client';
import { resolveAvatarColor } from '@/lib/ui/avatar';
import { compressAvatarImage } from '@/lib/ui/image-compress';

interface EditProfileFormProps {
  userId: string;
  initialDisplayName: string;
  initialUsername: string;
  initialBio: string;
  initialAvatarUrl: string | null;
  initialAvatarColor: string;
}

const COLOR_LABELS: Record<AvatarColor, string> = {
  '#B9A6FF': 'Roxo',
  '#7FB8FF': 'Azul',
  '#F4A6C6': 'Rosa',
  '#FFB86B': 'Laranja',
  '#FFE07A': 'Amarelo',
  '#7EE0B8': 'Menta',
  '#9AD1D4': 'Azul-petróleo',
  '#D7F75B': 'Limão',
};

const initialState: EditProfileActionState = {};

export function EditProfileForm({
  userId,
  initialDisplayName,
  initialUsername,
  initialBio,
  initialAvatarUrl,
  initialAvatarColor,
}: EditProfileFormProps) {
  const [displayName, setDisplayName] = useState(initialDisplayName);
  const [username, setUsername] = useState(initialUsername);
  const [bio, setBio] = useState(initialBio);
  const [avatarColor, setAvatarColor] = useState<AvatarColor>(
    resolveAvatarColor(initialAvatarColor, initialDisplayName),
  );
  const [avatarUrl, setAvatarUrl] = useState<string | null>(initialAvatarUrl);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarFeedback, setAvatarFeedback] = useState<{
    kind: 'error' | 'success';
    message: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [state, formAction, pending] = useActionState(updateProfileAction, initialState);

  const usernameValidation = validateUsername(username);
  const showUsernameHintError = username.trim().length > 0 && !usernameValidation.ok;
  const bioTooLong = bio.length > BIO_MAX_LENGTH;

  async function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }

    setAvatarFeedback(null);
    setAvatarBusy(true);

    try {
      const compressed = await compressAvatarImage(file);
      if (!compressed.ok) {
        setAvatarFeedback({ kind: 'error', message: compressed.error });
        return;
      }

      const supabase = createClient();
      const filePath = `${userId}/${crypto.randomUUID()}.webp`;

      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(filePath, compressed.blob, {
          contentType: 'image/webp',
          cacheControl: '31536000',
          upsert: false,
        });

      if (uploadError) {
        setAvatarFeedback({
          kind: 'error',
          message: 'Não foi possível enviar a foto agora. Tente novamente.',
        });
        return;
      }

      const {
        data: { publicUrl },
      } = supabase.storage.from('avatars').getPublicUrl(filePath);

      const saved = await updateAvatarUrlAction(publicUrl);
      if (!saved.ok) {
        // Clean up the newly uploaded file if saving to profile failed.
        await supabase.storage.from('avatars').remove([filePath]);
        setAvatarFeedback({ kind: 'error', message: saved.error });
        return;
      }

      setAvatarUrl(saved.avatarUrl);
      setAvatarFeedback({ kind: 'success', message: 'Foto atualizada.' });
    } catch {
      setAvatarFeedback({
        kind: 'error',
        message: 'Não foi possível enviar a foto agora. Verifique sua conexão e tente novamente.',
      });
    } finally {
      setAvatarBusy(false);
    }
  }

  async function handleRemoveAvatar() {
    setAvatarFeedback(null);
    setAvatarBusy(true);

    try {
      const result = await removeAvatarAction();
      if (!result.ok) {
        setAvatarFeedback({ kind: 'error', message: result.error });
        return;
      }

      setAvatarUrl(null);
      setAvatarFeedback({ kind: 'success', message: 'Foto removida. Suas iniciais voltaram.' });
    } catch {
      setAvatarFeedback({
        kind: 'error',
        message: 'Não foi possível remover a foto agora. Tente novamente.',
      });
    } finally {
      setAvatarBusy(false);
    }
  }

  return (
    <Surface as="section" padding="lg" className="space-y-8">
      {/* Avatar upload & color preview */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-4">
          <Avatar
            name={displayName.trim() || initialDisplayName}
            src={avatarUrl}
            color={avatarColor}
            size="lg"
          />

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
              onChange={handleAvatarChange}
              className="sr-only"
              aria-label="Selecionar foto de perfil"
              disabled={avatarBusy}
            />

            <Button
              type="button"
              variant="secondary"
              loading={avatarBusy}
              onClick={() => fileInputRef.current?.click()}
            >
              {avatarUrl ? 'Trocar foto' : 'Enviar foto'}
            </Button>

            {avatarUrl ? (
              <Button
                type="button"
                variant="ghost"
                disabled={avatarBusy}
                onClick={handleRemoveAvatar}
              >
                Remover foto
              </Button>
            ) : null}
          </div>
        </div>

        <p className="text-caption text-encarte">
          A imagem é cortada em quadrado e comprimida automaticamente antes do envio.
        </p>

        {avatarFeedback ? (
          <p
            role={avatarFeedback.kind === 'error' ? 'alert' : 'status'}
            className={[
              'text-caption',
              avatarFeedback.kind === 'error' ? 'text-atrito' : 'text-papel',
            ].join(' ')}
          >
            {avatarFeedback.message}
          </p>
        ) : null}
      </div>

      {/* Main profile form */}
      <form action={formAction} className="space-y-6 border-t border-linha pt-6" noValidate>
        <input type="hidden" name="avatar_color" value={avatarColor} />

        {/* Avatar color picker */}
        <fieldset className="space-y-2.5">
          <legend className="text-body font-semibold text-papel">Cor do avatar</legend>
          <p className="text-caption text-encarte">
            Usada quando você está sem foto, nas suas iniciais.
          </p>
          <div className="flex flex-wrap gap-2">
            {AVATAR_COLORS.map((color) => {
              const selected = avatarColor === color;
              const label = COLOR_LABELS[color];
              return (
                <button
                  key={color}
                  type="button"
                  onClick={() => setAvatarColor(color)}
                  aria-label={`Cor ${label}`}
                  aria-pressed={selected}
                  className={[
                    'inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-pill border transition-colors',
                    selected ? 'border-papel bg-vinil' : 'border-transparent hover:border-linha',
                  ].join(' ')}
                >
                  <span
                    className="h-7 w-7 rounded-pill"
                    style={{ backgroundColor: color }}
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>
          {state.fieldErrors?.avatar_color ? (
            <p role="alert" className="text-caption text-atrito">
              {state.fieldErrors.avatar_color}
            </p>
          ) : null}
        </fieldset>

        {/* Display name */}
        <div className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor="edit-display-name" className="text-body font-semibold text-papel">
              Nome
            </label>
            <span className="text-caption tabular-nums text-encarte">
              {displayName.trim().length}/{DISPLAY_NAME_MAX_LENGTH}
            </span>
          </div>
          <input
            id="edit-display-name"
            name="display_name"
            type="text"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            maxLength={DISPLAY_NAME_MAX_LENGTH}
            required
            aria-invalid={Boolean(state.fieldErrors?.display_name) || undefined}
            aria-describedby={state.fieldErrors?.display_name ? 'edit-display-name-error' : undefined}
            className="min-h-11 w-full rounded-control border border-borda-controle bg-vinil px-3.5 py-2.5 text-body text-papel placeholder:text-encarte focus:border-agulha"
          />
          {state.fieldErrors?.display_name ? (
            <p id="edit-display-name-error" role="alert" className="text-caption text-atrito">
              {state.fieldErrors.display_name}
            </p>
          ) : null}
        </div>

        {/* Username */}
        <div className="space-y-2">
          <label htmlFor="edit-username" className="block text-body font-semibold text-papel">
            @username
          </label>
          <div className="flex min-h-11 items-center rounded-control border border-borda-controle bg-vinil px-3.5 focus-within:border-agulha has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-agulha">
            <span className="select-none text-body text-encarte" aria-hidden="true">
              @
            </span>
            <input
              id="edit-username"
              name="username"
              type="text"
              value={username}
              onChange={(event) => setUsername(normalizeUsername(event.target.value))}
              maxLength={USERNAME_MAX_LENGTH}
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              required
              aria-invalid={
                Boolean(state.fieldErrors?.username || showUsernameHintError) || undefined
              }
              aria-describedby="edit-username-hint"
              className="w-full bg-transparent py-2.5 pl-1 text-body text-papel placeholder:text-encarte focus:outline-none"
            />
          </div>
          <p
            id="edit-username-hint"
            aria-live="polite"
            className={[
              'text-caption',
              state.fieldErrors?.username || showUsernameHintError ? 'text-atrito' : 'text-encarte',
            ].join(' ')}
          >
            {state.fieldErrors?.username ??
              (showUsernameHintError
                ? usernameValidation.error
                : 'De 3 a 20 caracteres: letras minúsculas, números, ponto (.) ou sublinhado (_).')}
          </p>
        </div>

        {/* Bio */}
        <div className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor="edit-bio" className="text-body font-semibold text-papel">
              Bio
            </label>
            <span
              className={[
                'text-caption tabular-nums',
                bioTooLong ? 'text-atrito' : 'text-encarte',
              ].join(' ')}
            >
              {bio.length}/{BIO_MAX_LENGTH}
            </span>
          </div>
          <textarea
            id="edit-bio"
            name="bio"
            value={bio}
            onChange={(event) => setBio(event.target.value)}
            maxLength={BIO_MAX_LENGTH}
            rows={3}
            placeholder="O que você anda ouvindo?"
            aria-invalid={Boolean(state.fieldErrors?.bio || bioTooLong) || undefined}
            aria-describedby={state.fieldErrors?.bio ? 'edit-bio-error' : undefined}
            className="w-full resize-y rounded-control border border-borda-controle bg-vinil px-3.5 py-2.5 text-body text-papel placeholder:text-encarte focus:border-agulha"
          />
          {state.fieldErrors?.bio ? (
            <p id="edit-bio-error" role="alert" className="text-caption text-atrito">
              {state.fieldErrors.bio}
            </p>
          ) : null}
        </div>

        {state.error ? (
          <div
            role="alert"
            className="rounded-control border border-atrito/40 bg-vinil px-4 py-3 text-caption text-atrito"
          >
            {state.error}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <Button type="submit" variant="primary" loading={pending} disabled={avatarBusy}>
            Salvar alterações
          </Button>
          <Link
            href={`/u/${initialUsername}`}
            className="inline-flex min-h-11 items-center justify-center rounded-control px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha/60"
          >
            Cancelar
          </Link>
        </div>
      </form>
    </Surface>
  );
}

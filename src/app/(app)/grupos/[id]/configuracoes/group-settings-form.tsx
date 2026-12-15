'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Surface } from '@/components/ui/surface';
import { updateGroupSettingsAction } from '@/lib/actions/group';
import { GROUP_NAME_MAX_LENGTH, validateGroupSettings } from '@/lib/domain/group';
import { useLocale, useTranslations } from '@/lib/i18n/client';

interface GroupSettingsFormProps {
  groupId: string;
  initialName: string;
  initialRoundDurationDays: number;
  initialPickerTimeoutHours: number;
}

export function GroupSettingsForm({
  groupId,
  initialName,
  initialRoundDurationDays,
  initialPickerTimeoutHours,
}: GroupSettingsFormProps) {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations('groups');
  const [name, setName] = useState(initialName);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    setError(null);

    const validation = validateGroupSettings(
      {
        name,
        roundDurationDays: initialRoundDurationDays,
        pickerTimeoutHours: initialPickerTimeoutHours,
      },
      locale,
    );

    if (!validation.ok) {
      setError(validation.error);
      return;
    }

    startTransition(async () => {
      const result = await updateGroupSettingsAction(groupId, validation.value);
      if (!result.ok) {
        setError(result.error);
        return;
      }

      setName(result.data.name);
      setNotice(t('groupNameSavedNotice'));
      router.refresh();
    });
  }

  return (
    <section
      aria-labelledby="group-settings-heading"
      className="space-y-4 border-t border-linha pt-6"
    >
      <div className="space-y-1">
        <h2 id="group-settings-heading" className="text-sub font-semibold text-papel">
          {t('groupDetailsHeading')}
        </h2>
        <p className="text-caption text-encarte">{t('groupDetailsDesc')}</p>
      </div>

      <Surface padding="md">
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <label
              htmlFor="group-name-input"
              className="block text-caption font-semibold text-papel"
            >
              {t('groupNameLabel')}
            </label>
            <input
              id="group-name-input"
              name="name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={GROUP_NAME_MAX_LENGTH}
              required
              aria-invalid={Boolean(error) || undefined}
              aria-describedby={error ? 'group-name-error' : undefined}
              className="min-h-11 w-full rounded-control border border-borda-controle bg-vinil px-3.5 py-2.5 text-body text-papel focus:border-agulha"
            />
          </div>

          {notice ? (
            <p role="status" aria-live="polite" className="text-caption font-semibold text-agulha">
              {notice}
            </p>
          ) : null}

          {error ? (
            <p id="group-name-error" role="alert" className="text-caption text-atrito">
              {error}
            </p>
          ) : null}

          <Button type="submit" variant="secondary" loading={isPending}>
            {t('saveSettingsButton')}
          </Button>
        </form>
      </Surface>
    </section>
  );
}

'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Surface } from '@/components/ui/surface';
import { updateGroupSettingsAction } from '@/lib/actions/group';
import {
  GROUP_NAME_MAX_LENGTH,
  PICKER_TIMEOUT_MAX_HOURS,
  PICKER_TIMEOUT_MIN_HOURS,
  ROUND_DURATION_MAX_DAYS,
  ROUND_DURATION_MIN_DAYS,
  validateGroupSettings,
} from '@/lib/domain/group';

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
  const [name, setName] = useState(initialName);
  const [roundDurationDays, setRoundDurationDays] = useState(initialRoundDurationDays);
  const [pickerTimeoutHours, setPickerTimeoutHours] = useState(initialPickerTimeoutHours);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    setError(null);

    const validation = validateGroupSettings({
      name,
      roundDurationDays,
      pickerTimeoutHours,
    });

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
      setRoundDurationDays(result.data.roundDurationDays);
      setPickerTimeoutHours(result.data.pickerTimeoutHours);
      setNotice('Configurações salvas');
      router.refresh();
    });
  }

  return (
    <section aria-labelledby="group-settings-heading" className="space-y-4 border-t border-linha pt-6">
      <div className="space-y-1">
        <h2 id="group-settings-heading" className="text-sub font-semibold text-papel">
          Dados do grupo
        </h2>
        <p className="text-caption text-encarte">
          Ajuste o nome e as regras padrão das rodadas semanais do grupo.
        </p>
      </div>

      <Surface padding="md">
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <label htmlFor="group-name-input" className="block text-caption font-semibold text-papel">
              Nome do grupo
            </label>
            <input
              id="group-name-input"
              name="name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={GROUP_NAME_MAX_LENGTH}
              required
              className="min-h-11 w-full rounded-control border border-linha bg-vinil px-3.5 py-2.5 text-body text-papel focus:border-agulha focus:outline-none"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="round-duration-input"
                className="block text-caption font-semibold text-papel"
              >
                Duração da rodada (dias)
              </label>
              <input
                id="round-duration-input"
                name="roundDurationDays"
                type="number"
                min={ROUND_DURATION_MIN_DAYS}
                max={ROUND_DURATION_MAX_DAYS}
                value={roundDurationDays}
                onChange={(event) => setRoundDurationDays(Number(event.target.value))}
                className="min-h-11 w-full rounded-control border border-linha bg-vinil px-3.5 py-2.5 text-body tabular-nums text-papel focus:border-agulha focus:outline-none"
              />
              <p className="text-caption text-encarte">
                De {ROUND_DURATION_MIN_DAYS} a {ROUND_DURATION_MAX_DAYS} dias (padrão: 7).
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="picker-timeout-input"
                className="block text-caption font-semibold text-papel"
              >
                Prazo para escolher o disco (horas)
              </label>
              <input
                id="picker-timeout-input"
                name="pickerTimeoutHours"
                type="number"
                min={PICKER_TIMEOUT_MIN_HOURS}
                max={PICKER_TIMEOUT_MAX_HOURS}
                value={pickerTimeoutHours}
                onChange={(event) => setPickerTimeoutHours(Number(event.target.value))}
                className="min-h-11 w-full rounded-control border border-linha bg-vinil px-3.5 py-2.5 text-body tabular-nums text-papel focus:border-agulha focus:outline-none"
              />
              <p className="text-caption text-encarte">
                De {PICKER_TIMEOUT_MIN_HOURS} a {PICKER_TIMEOUT_MAX_HOURS} horas (padrão: 48).
              </p>
            </div>
          </div>

          {notice ? (
            <p role="status" aria-live="polite" className="text-caption font-semibold text-agulha">
              {notice}
            </p>
          ) : null}

          {error ? (
            <p role="alert" className="text-caption text-atrito">
              {error}
            </p>
          ) : null}

          <Button type="submit" variant="secondary" loading={isPending}>
            Salvar configurações
          </Button>
        </form>
      </Surface>
    </section>
  );
}

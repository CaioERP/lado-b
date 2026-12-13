'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { Surface } from '@/components/ui/surface';
import { updateGroupSettingsAction } from '@/lib/actions/group';
import { startRoundsAction, stopRoundsAction } from '@/lib/actions/round';
import type { GroupSettingsRotationMember } from '@/lib/data/groups';
import {
  PICKER_TIMEOUT_MAX_HOURS,
  PICKER_TIMEOUT_MIN_HOURS,
  ROUND_DURATION_MAX_DAYS,
  ROUND_DURATION_MIN_DAYS,
  validateGroupSettings,
} from '@/lib/domain/group';

interface RoundsSettingsSectionProps {
  groupId: string;
  groupName: string;
  initialRoundsEnabled: boolean;
  initialRoundDurationDays: number;
  initialPickerTimeoutHours: number;
  hasOpenRound: boolean;
  currentRoundNumber: number | null;
  rotationMembers: GroupSettingsRotationMember[];
}

export function RoundsSettingsSection({
  groupId,
  groupName,
  initialRoundsEnabled,
  initialRoundDurationDays,
  initialPickerTimeoutHours,
  hasOpenRound,
  currentRoundNumber,
  rotationMembers,
}: RoundsSettingsSectionProps) {
  const router = useRouter();
  const [roundsEnabled, setRoundsEnabled] = useState(initialRoundsEnabled);
  const [roundDurationDays, setRoundDurationDays] = useState(initialRoundDurationDays);
  const [pickerTimeoutHours, setPickerTimeoutHours] = useState(initialPickerTimeoutHours);
  const [stopSheetOpen, setStopSheetOpen] = useState(false);

  const [toggleNotice, setToggleNotice] = useState<string | null>(null);
  const [toggleError, setToggleError] = useState<string | null>(null);
  const [configNotice, setConfigNotice] = useState<string | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);

  const [isToggling, startToggleTransition] = useTransition();
  const [isSavingConfig, startSaveConfigTransition] = useTransition();

  function handleStartRounds() {
    setToggleNotice(null);
    setToggleError(null);

    startToggleTransition(async () => {
      const result = await startRoundsAction(groupId);
      if (!result.ok) {
        setToggleError(result.error);
        return;
      }

      setRoundsEnabled(true);
      setToggleNotice('Rodadas iniciadas');
      router.refresh();
    });
  }

  function handleConfirmStopRounds() {
    setToggleNotice(null);
    setToggleError(null);

    startToggleTransition(async () => {
      const result = await stopRoundsAction(groupId);
      if (!result.ok) {
        setStopSheetOpen(false);
        setToggleError(result.error);
        return;
      }

      setStopSheetOpen(false);
      setRoundsEnabled(false);
      setToggleNotice(
        hasOpenRound
          ? 'Rodadas pausadas. A rodada aberta termina no prazo normal.'
          : 'Rodadas pausadas',
      );
      router.refresh();
    });
  }

  function handleSaveConfig(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setConfigNotice(null);
    setConfigError(null);

    const validation = validateGroupSettings({
      name: groupName,
      roundDurationDays,
      pickerTimeoutHours,
    });

    if (!validation.ok) {
      setConfigError(validation.error);
      return;
    }

    startSaveConfigTransition(async () => {
      const result = await updateGroupSettingsAction(groupId, validation.value);
      if (!result.ok) {
        setConfigError(result.error);
        return;
      }

      setRoundDurationDays(result.data.roundDurationDays);
      setPickerTimeoutHours(result.data.pickerTimeoutHours);
      setConfigNotice('Regras das rodadas salvas');
      router.refresh();
    });
  }

  return (
    <section
      id="rodadas"
      aria-labelledby="group-rounds-heading"
      className="space-y-5 border-t border-linha pt-6"
    >
      <div className="space-y-1">
        <h2 id="group-rounds-heading" className="text-sub font-semibold text-papel">
          Rodadas
        </h2>
        <p className="max-w-[60ch] text-caption text-encarte">
          Um membro escolhe o disco da vez e as notas ficam às cegas até cada pessoa avaliar ou o
          prazo fechar.
        </p>
      </div>

      <Surface padding="md" className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-body font-semibold text-papel">
              {roundsEnabled ? 'Rodadas ativas' : 'Rodadas desativadas'}
            </p>
            <p className="max-w-[52ch] text-caption text-encarte">
              {roundsEnabled
                ? 'Ao fechar uma rodada, a próxima abre automaticamente seguindo o rodízio.'
                : hasOpenRound && currentRoundNumber
                  ? `A Rodada ${currentRoundNumber} segue aberta até o prazo, mas nenhuma nova rodada será criada.`
                  : 'Inicie as rodadas para abrir a primeira escolha seguindo a ordem do rodízio.'}
            </p>
            {currentRoundNumber ? (
              <Link
                href={`/grupos/${groupId}/rodadas/${currentRoundNumber}`}
                className="inline-flex min-h-11 items-center text-caption font-semibold text-contraponto hover:text-contraponto/80"
              >
                Abrir Rodada {currentRoundNumber}
              </Link>
            ) : null}
          </div>

          {roundsEnabled ? (
            <Button
              type="button"
              variant="secondary"
              loading={isToggling}
              onClick={() => setStopSheetOpen(true)}
              className="shrink-0 text-atrito hover:text-atrito"
            >
              Pausar rodadas
            </Button>
          ) : (
            <Button
              type="button"
              variant="primary"
              loading={isToggling}
              onClick={handleStartRounds}
              className="shrink-0"
            >
              Iniciar rodadas
            </Button>
          )}
        </div>

        {toggleNotice ? (
          <p role="status" aria-live="polite" className="text-caption font-semibold text-agulha">
            {toggleNotice}
          </p>
        ) : null}

        {toggleError ? (
          <p role="alert" className="text-caption text-atrito">
            {toggleError}
          </p>
        ) : null}

        <form
          onSubmit={handleSaveConfig}
          className="space-y-4 border-t border-linha pt-5"
          noValidate
        >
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
                aria-invalid={Boolean(configError) || undefined}
                aria-describedby={
                  configError ? 'round-duration-hint rounds-config-error' : 'round-duration-hint'
                }
                className="min-h-11 w-full rounded-control border border-borda-controle bg-vinil px-3.5 py-2.5 text-body tabular-nums text-papel focus:border-agulha"
              />
              <p id="round-duration-hint" className="text-caption text-encarte">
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
                aria-invalid={Boolean(configError) || undefined}
                aria-describedby={
                  configError ? 'picker-timeout-hint rounds-config-error' : 'picker-timeout-hint'
                }
                className="min-h-11 w-full rounded-control border border-borda-controle bg-vinil px-3.5 py-2.5 text-body tabular-nums text-papel focus:border-agulha"
              />
              <p id="picker-timeout-hint" className="text-caption text-encarte">
                De {PICKER_TIMEOUT_MIN_HOURS} a {PICKER_TIMEOUT_MAX_HOURS} horas (padrão: 48).
              </p>
            </div>
          </div>

          {configNotice ? (
            <p role="status" aria-live="polite" className="text-caption font-semibold text-agulha">
              {configNotice}
            </p>
          ) : null}

          {configError ? (
            <p id="rounds-config-error" role="alert" className="text-caption text-atrito">
              {configError}
            </p>
          ) : null}

          <Button type="submit" variant="secondary" loading={isSavingConfig}>
            Salvar regras das rodadas
          </Button>
        </form>
      </Surface>

      <div className="space-y-2.5">
        <h3 className="text-caption font-semibold text-encarte">Ordem do rodízio</h3>
        <ol
          aria-label="Ordem do rodízio"
          className="divide-y divide-linha border-t border-linha"
        >
          {rotationMembers.map((member, index) => (
            <li key={member.userId} className="flex min-h-12 items-center gap-3 py-2.5">
              <span className="w-6 shrink-0 text-right text-caption font-semibold tabular-nums text-encarte">
                {index + 1}
              </span>
              <Avatar
                name={member.displayName}
                src={member.avatarUrl}
                color={member.avatarColor}
                size="sm"
                decorative
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-body font-semibold text-papel">{member.displayName}</p>
                <p className="truncate text-caption text-encarte">@{member.username}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      <Sheet
        open={stopSheetOpen}
        onClose={() => {
          if (!isToggling) {
            setStopSheetOpen(false);
          }
        }}
        title="Pausar rodadas?"
        description={
          hasOpenRound
            ? 'Nenhuma nova rodada será criada. A rodada aberta continua valendo até o prazo normal.'
            : 'Nenhuma nova rodada será criada. Se houver uma escolha em aberto sem disco, ela será encerrada.'
        }
      >
        <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="ghost"
            disabled={isToggling}
            onClick={() => setStopSheetOpen(false)}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            variant="danger"
            loading={isToggling}
            onClick={handleConfirmStopRounds}
          >
            Pausar rodadas
          </Button>
        </div>
      </Sheet>
    </section>
  );
}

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
import { useLocale, useTranslations } from '@/lib/i18n/client';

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
  const locale = useLocale();
  const t = useTranslations('groups');
  const tCommon = useTranslations('common');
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
      setToggleNotice(t('roundsStartedNotice'));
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
      setToggleNotice(hasOpenRound ? t('roundsPausedWithOpenNotice') : t('roundsPausedNotice'));
      router.refresh();
    });
  }

  function handleSaveConfig(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setConfigNotice(null);
    setConfigError(null);

    const validation = validateGroupSettings(
      {
        name: groupName,
        roundDurationDays,
        pickerTimeoutHours,
      },
      locale,
    );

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
      setConfigNotice(t('roundsConfigSavedNotice'));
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
          {t('roundsSettingsHeading')}
        </h2>
        <p className="max-w-[60ch] text-caption text-encarte">{t('roundsSettingsDesc')}</p>
      </div>

      <Surface padding="md" className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-body font-semibold text-papel">
              {roundsEnabled ? t('roundsActiveTitle') : t('roundsInactiveTitle')}
            </p>
            <p className="max-w-[52ch] text-caption text-encarte">
              {roundsEnabled
                ? t('roundsActiveDesc')
                : hasOpenRound && currentRoundNumber
                  ? t('roundsInactiveWithOpenDesc', { number: currentRoundNumber })
                  : t('roundsInactiveDefaultDesc')}
            </p>
            {currentRoundNumber ? (
              <Link
                href={`/grupos/${groupId}/rodadas/${currentRoundNumber}`}
                className="inline-flex min-h-11 items-center text-caption font-semibold text-contraponto hover:text-contraponto/80"
              >
                {t('openRoundLink', { number: currentRoundNumber })}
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
              {t('pauseRoundsButton')}
            </Button>
          ) : (
            <Button
              type="button"
              variant="primary"
              loading={isToggling}
              onClick={handleStartRounds}
              className="shrink-0"
            >
              {t('startRoundsButton')}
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
                {t('roundDurationLabel')}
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
                {t('roundDurationHint', {
                  min: ROUND_DURATION_MIN_DAYS,
                  max: ROUND_DURATION_MAX_DAYS,
                })}
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="picker-timeout-input"
                className="block text-caption font-semibold text-papel"
              >
                {t('pickerTimeoutLabel')}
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
                {t('pickerTimeoutHint', {
                  min: PICKER_TIMEOUT_MIN_HOURS,
                  max: PICKER_TIMEOUT_MAX_HOURS,
                })}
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
            {t('saveRoundsConfigButton')}
          </Button>
        </form>
      </Surface>

      <div className="space-y-2.5">
        <h3 className="text-caption font-semibold text-encarte">{t('rotationOrderHeading')}</h3>
        <ol
          aria-label={t('rotationOrderHeading')}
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
        title={t('pauseRoundsSheetTitle')}
        description={
          hasOpenRound ? t('pauseRoundsSheetWithOpenDesc') : t('pauseRoundsSheetDefaultDesc')
        }
      >
        <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="ghost"
            disabled={isToggling}
            onClick={() => setStopSheetOpen(false)}
          >
            {tCommon('cancel')}
          </Button>
          <Button
            type="button"
            variant="danger"
            loading={isToggling}
            onClick={handleConfirmStopRounds}
          >
            {t('pauseRoundsButton')}
          </Button>
        </div>
      </Sheet>
    </section>
  );
}

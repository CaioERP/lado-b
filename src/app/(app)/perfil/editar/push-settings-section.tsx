'use client';

import { useEffect, useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Surface } from '@/components/ui/surface';
import {
  deletePushSubscription,
  savePushSubscription,
  sendTestPush,
  updatePushPreferences,
} from '@/lib/actions/push';
import { PUSH_KIND_GROUPS } from '@/lib/domain/push';
import type { NotificationKind } from '@/lib/domain/social';

interface PushSettingsSectionProps {
  initialSubscribedEndpoints: string[];
  initialSubscriptionCount: number;
  initialDisabledKinds: NotificationKind[];
  vapidPublicKey: string | null;
}

type DevicePushState =
  'checking' | 'unsupported' | 'ios_install_required' | 'denied' | 'disabled' | 'active';

interface FeedbackMessage {
  kind: 'error' | 'success';
  message: string;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function detectIosBrowser(): boolean {
  const ua = navigator.userAgent || '';
  const isClassicIos =
    /iPad|iPhone|iPod/.test(ua) && !(window as Window & { MSStream?: unknown }).MSStream;
  const isIpadOsDesktopMode = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return isClassicIos || isIpadOsDesktopMode;
}

function detectStandaloneMode(): boolean {
  const mediaStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const navigatorStandalone =
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return mediaStandalone || navigatorStandalone;
}

export function PushSettingsSection({
  initialSubscribedEndpoints,
  initialSubscriptionCount,
  initialDisabledKinds,
  vapidPublicKey,
}: PushSettingsSectionProps) {
  const [deviceState, setDeviceState] = useState<DevicePushState>('checking');
  const [activeEndpoint, setActiveEndpoint] = useState<string | null>(null);
  const [subscriptionCount, setSubscriptionCount] = useState<number>(initialSubscriptionCount);
  const [disabledKinds, setDisabledKinds] = useState<NotificationKind[]>(initialDisabledKinds);

  const [deviceFeedback, setDeviceFeedback] = useState<FeedbackMessage | null>(null);
  const [prefsFeedback, setPrefsFeedback] = useState<FeedbackMessage | null>(null);

  const [subscribing, setSubscribing] = useState(false);
  const [unsubscribing, setUnsubscribing] = useState(false);
  const [testing, setTesting] = useState(false);
  const [prefsPending, startPrefsTransition] = useTransition();

  const initialEndpointsKey = initialSubscribedEndpoints.join('\n');

  useEffect(() => {
    let cancelled = false;
    const knownEndpoints = new Set(initialEndpointsKey ? initialEndpointsKey.split('\n') : []);

    async function inspectDeviceState() {
      if (typeof window === 'undefined') {
        return;
      }

      if (detectIosBrowser() && !detectStandaloneMode()) {
        if (!cancelled) {
          setDeviceState('ios_install_required');
        }
        return;
      }

      const supported =
        'serviceWorker' in navigator &&
        'PushManager' in window &&
        'Notification' in window &&
        Boolean(vapidPublicKey);

      if (!supported) {
        if (!cancelled) {
          setDeviceState('unsupported');
        }
        return;
      }

      if (Notification.permission === 'denied') {
        if (!cancelled) {
          setDeviceState('denied');
        }
        return;
      }

      try {
        const existingRegistration =
          (await navigator.serviceWorker.getRegistration('/')) ??
          (await navigator.serviceWorker.register('/sw.js', {
            scope: '/',
            updateViaCache: 'none',
          }));
        const sub = await existingRegistration.pushManager.getSubscription();
        if (cancelled) {
          return;
        }

        if (sub && knownEndpoints.has(sub.endpoint)) {
          setActiveEndpoint(sub.endpoint);
          setDeviceState('active');
        } else {
          setActiveEndpoint(null);
          setDeviceState('disabled');
        }
      } catch {
        if (!cancelled) {
          setActiveEndpoint(null);
          setDeviceState('disabled');
        }
      }
    }

    void inspectDeviceState();

    return () => {
      cancelled = true;
    };
  }, [initialEndpointsKey, vapidPublicKey]);

  async function handleEnableNotifications() {
    if (subscribing || !vapidPublicKey) {
      return;
    }

    setSubscribing(true);
    setDeviceFeedback(null);

    try {
      let permission = Notification.permission;
      if (permission === 'default') {
        permission = await Notification.requestPermission();
      }

      if (permission === 'denied') {
        setDeviceState('denied');
        return;
      }

      if (permission !== 'granted') {
        setDeviceFeedback({
          kind: 'error',
          message: 'Permissão não concedida. Você pode tentar novamente quando quiser.',
        });
        return;
      }

      await navigator.serviceWorker.register('/sw.js', {
        scope: '/',
        updateViaCache: 'none',
      });
      const registration = await navigator.serviceWorker.ready;

      let subscription = await registration.pushManager.getSubscription();
      if (subscription && !initialSubscribedEndpoints.includes(subscription.endpoint)) {
        await subscription.unsubscribe().catch(() => {});
        subscription = null;
      }
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
        });
      }

      const serialized = subscription.toJSON();
      const result = await savePushSubscription({
        endpoint: serialized.endpoint ?? subscription.endpoint,
        keys: {
          p256dh: serialized.keys?.p256dh,
          auth: serialized.keys?.auth,
        },
        userAgent: navigator.userAgent,
      });

      if (!result.ok) {
        await subscription.unsubscribe().catch(() => {});
        setDeviceFeedback({ kind: 'error', message: result.error });
        return;
      }

      setActiveEndpoint(subscription.endpoint);
      setSubscriptionCount(result.subscriptionCount);
      setDeviceState('active');
      setDeviceFeedback({
        kind: 'success',
        message: 'Notificações ativadas neste aparelho.',
      });
    } catch {
      setDeviceFeedback({
        kind: 'error',
        message: 'Não foi possível ativar as notificações neste aparelho agora. Tente novamente.',
      });
    } finally {
      setSubscribing(false);
    }
  }

  async function handleDisableNotifications() {
    if (unsubscribing) {
      return;
    }

    setUnsubscribing(true);
    setDeviceFeedback(null);

    try {
      const registration = await navigator.serviceWorker.getRegistration('/');
      const subscription = await registration?.pushManager.getSubscription();
      const endpointToRemove = subscription?.endpoint ?? activeEndpoint;

      if (endpointToRemove) {
        const result = await deletePushSubscription(endpointToRemove);
        if (!result.ok) {
          setDeviceFeedback({ kind: 'error', message: result.error });
          return;
        }
        setSubscriptionCount(result.subscriptionCount);
      }

      if (subscription) {
        await subscription.unsubscribe().catch(() => {});
      }

      setActiveEndpoint(null);
      setDeviceState('disabled');
      setDeviceFeedback({
        kind: 'success',
        message: 'Notificações desativadas neste aparelho.',
      });
    } catch {
      setDeviceFeedback({
        kind: 'error',
        message: 'Não foi possível desativar neste aparelho agora. Tente novamente.',
      });
    } finally {
      setUnsubscribing(false);
    }
  }

  async function handleSendTest() {
    if (testing) {
      return;
    }

    setTesting(true);
    setDeviceFeedback(null);

    try {
      const result = await sendTestPush();
      if (!result.ok) {
        setDeviceFeedback({ kind: 'error', message: result.error });
        return;
      }
      setDeviceFeedback({ kind: 'success', message: result.message });
    } catch {
      setDeviceFeedback({
        kind: 'error',
        message: 'Não foi possível enviar a notificação de teste agora. Tente novamente.',
      });
    } finally {
      setTesting(false);
    }
  }

  function handleToggleKind(kind: NotificationKind, enabled: boolean) {
    if (prefsPending) {
      return;
    }

    const previous = disabledKinds;
    const nextDisabled = enabled
      ? previous.filter((item) => item !== kind)
      : Array.from(new Set([...previous, kind]));

    setDisabledKinds(nextDisabled);
    setPrefsFeedback(null);

    startPrefsTransition(async () => {
      try {
        const result = await updatePushPreferences(nextDisabled);
        if (!result.ok) {
          setDisabledKinds(previous);
          setPrefsFeedback({ kind: 'error', message: result.error });
          return;
        }

        setDisabledKinds(result.disabledKinds);
        setPrefsFeedback({
          kind: 'success',
          message: 'Preferências de notificação salvas.',
        });
      } catch {
        setDisabledKinds(previous);
        setPrefsFeedback({
          kind: 'error',
          message: 'Não foi possível salvar suas preferências agora. Tente novamente.',
        });
      }
    });
  }

  const showPreferences = subscriptionCount > 0 || deviceState === 'active';

  return (
    <Surface
      as="section"
      id="notificacoes"
      aria-labelledby="push-settings-heading"
      padding="lg"
      className="scroll-mt-20 space-y-6"
    >
      <div className="space-y-1">
        <h2 id="push-settings-heading" className="text-sub font-semibold text-papel">
          Notificações no celular
        </h2>
        <p className="max-w-[58ch] text-caption text-encarte">
          Receba avisos de rodadas, escolhas, comentários e retrospectiva mesmo com o Lado B
          fechado.
        </p>
      </div>

      {/* Device activation state */}
      <div className="space-y-3" data-testid="push-device-state" data-state={deviceState}>
        {deviceState === 'checking' ? (
          <p className="text-caption text-encarte">Verificando suporte neste aparelho…</p>
        ) : null}

        {deviceState === 'ios_install_required' ? (
          <div className="rounded-control border border-linha bg-vinil p-4 text-caption text-papel">
            <p className="font-semibold">Instale o Lado B para ativar no iPhone ou iPad</p>
            <p className="mt-1 text-encarte">
              Adicione o Lado B à tela de início pelo botão Compartilhar do Safari para ativar as
              notificações neste aparelho.
            </p>
          </div>
        ) : null}

        {deviceState === 'unsupported' ? (
          <p className="rounded-control border border-linha bg-vinil p-4 text-caption text-encarte">
            Este navegador não oferece suporte a notificações com o app fechado. Tente abrir o Lado
            B no Chrome, Edge, Firefox ou Safari instalado na tela de início.
          </p>
        ) : null}

        {deviceState === 'denied' ? (
          <div className="rounded-control border border-atrito/40 bg-vinil p-4 text-caption">
            <p className="font-semibold text-papel">Notificações bloqueadas neste navegador</p>
            <p className="mt-1 text-encarte">
              Para liberar, abra as configurações do site na barra de endereço (ou nos ajustes do
              aparelho), permita notificações para o Lado B e recarregue esta página.
            </p>
          </div>
        ) : null}

        {deviceState === 'disabled' ? (
          <div className="space-y-3">
            <p className="text-caption text-encarte">
              {subscriptionCount > 0
                ? `As notificações estão desativadas neste aparelho (ativas em ${subscriptionCount} ${subscriptionCount === 1 ? 'outro aparelho' : 'outros aparelhos'}).`
                : 'As notificações estão desativadas neste aparelho.'}
            </p>
            <div>
              <Button
                type="button"
                variant="primary"
                loading={subscribing}
                onClick={handleEnableNotifications}
              >
                {subscribing ? 'Ativando…' : 'Ativar notificações'}
              </Button>
            </div>
          </div>
        ) : null}

        {deviceState === 'active' ? (
          <div className="space-y-3">
            <p className="text-caption text-papel">
              Notificações ativas neste aparelho.
              {subscriptionCount > 1 ? (
                <span className="text-encarte">
                  {' '}
                  Total de {subscriptionCount} aparelhos conectados.
                </span>
              ) : null}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="button"
                variant="secondary"
                loading={testing}
                disabled={unsubscribing}
                onClick={handleSendTest}
              >
                {testing ? 'Enviando…' : 'Enviar notificação de teste'}
              </Button>
              <Button
                type="button"
                variant="secondary"
                loading={unsubscribing}
                disabled={testing}
                onClick={handleDisableNotifications}
              >
                {unsubscribing ? 'Desativando…' : 'Desativar neste aparelho'}
              </Button>
            </div>
          </div>
        ) : null}

        <div aria-live="polite" aria-atomic="true">
          {deviceFeedback ? (
            <p
              role={deviceFeedback.kind === 'error' ? 'alert' : 'status'}
              className={[
                'text-caption',
                deviceFeedback.kind === 'error' ? 'text-atrito' : 'text-papel',
              ].join(' ')}
            >
              {deviceFeedback.message}
            </p>
          ) : null}
        </div>
      </div>

      {/* Per-kind notification preferences (shown when the user has >= 1 active subscription) */}
      {showPreferences ? (
        <div
          className="space-y-6 border-t border-linha pt-6"
          data-testid="push-preferences-section"
        >
          <div className="space-y-1">
            <h3 className="text-body font-semibold text-papel">O que você quer receber</h3>
            <p className="text-caption text-encarte">
              Essas escolhas valem para todos os seus aparelhos conectados.
            </p>
          </div>

          <div className="space-y-6">
            {PUSH_KIND_GROUPS.map((group) => (
              <fieldset key={group.id} className="space-y-3">
                <legend className="text-caption font-semibold uppercase tracking-wide text-encarte">
                  {group.title}
                </legend>

                <div className="space-y-3">
                  {group.options.map((option) => {
                    const enabled = !disabledKinds.includes(option.kind);
                    const inputId = `push-pref-${option.kind}`;
                    const labelId = `${inputId}-label`;
                    const hintId = `${inputId}-hint`;

                    return (
                      <div key={option.kind} className="flex items-start justify-between gap-4">
                        <div className="min-w-0 space-y-0.5">
                          <label
                            id={labelId}
                            htmlFor={inputId}
                            className="block cursor-pointer text-body font-semibold text-papel"
                          >
                            {option.label}
                          </label>
                          <p id={hintId} className="max-w-[56ch] text-caption text-encarte">
                            {option.description}
                          </p>
                        </div>

                        <div className="relative inline-flex min-h-11 min-w-12 shrink-0 items-center justify-end">
                          <input
                            id={inputId}
                            type="checkbox"
                            role="switch"
                            checked={enabled}
                            disabled={prefsPending}
                            onChange={(event) =>
                              handleToggleKind(option.kind, event.target.checked)
                            }
                            aria-labelledby={labelId}
                            aria-describedby={hintId}
                            className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
                          />
                          <span
                            aria-hidden="true"
                            className={[
                              'pointer-events-none inline-flex h-7 w-12 items-center rounded-pill border transition-colors motion-reduce:transition-none peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-agulha peer-disabled:opacity-50',
                              enabled
                                ? 'border-agulha bg-agulha'
                                : 'border-borda-controle bg-vinil',
                            ].join(' ')}
                          >
                            <span
                              className={[
                                'inline-block h-5 w-5 rounded-pill transition-transform motion-reduce:transition-none',
                                enabled ? 'translate-x-6 bg-vinil' : 'translate-x-1 bg-encarte',
                              ].join(' ')}
                            />
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </fieldset>
            ))}
          </div>

          <div aria-live="polite" aria-atomic="true">
            {prefsFeedback ? (
              <p
                role={prefsFeedback.kind === 'error' ? 'alert' : 'status'}
                className={[
                  'text-caption',
                  prefsFeedback.kind === 'error' ? 'text-atrito' : 'text-papel',
                ].join(' ')}
              >
                {prefsFeedback.message}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
    </Surface>
  );
}

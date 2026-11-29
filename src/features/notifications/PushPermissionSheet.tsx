import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { FirebaseMessaging } from '@capacitor-firebase/messaging';
import { useFeatureFlag } from '../../lib/featureFlags';
import { refreshPushRegistration } from '../../lib/push';

const PROMPTED_KEY = 'tohobil.push.prompted';

/**
 * Asks once, after sign-in, whether to turn on notifications. The system
 * permission dialog only appears after the person taps "Turn on".
 */
export function PushPermissionSheet({ onToast }: { onToast: (message: string) => void }) {
  const { t } = useTranslation();
  const pushAvailable = useFeatureFlag('push');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!pushAvailable || !Capacitor.isNativePlatform()) return;
    let cancelled = false;
    void (async () => {
      if ((await Preferences.get({ key: PROMPTED_KEY })).value) return;
      const permission = await FirebaseMessaging.checkPermissions().catch(() => null);
      if (permission?.receive === 'denied') return;
      if (permission?.receive === 'granted') {
        await Preferences.set({ key: PROMPTED_KEY, value: '1' });
        void refreshPushRegistration(true).catch(() => false);
        return;
      }
      // Let the first screen settle before asking.
      window.setTimeout(() => !cancelled && setOpen(true), 1500);
    })();
    return () => {
      cancelled = true;
    };
  }, [pushAvailable]);

  const close = async () => {
    await Preferences.set({ key: PROMPTED_KEY, value: '1' });
    setOpen(false);
  };

  const enable = async () => {
    setBusy(true);
    const ok = await refreshPushRegistration(true).catch(() => false);
    setBusy(false);
    await close();
    onToast(t(ok ? 'notifications.pushReady' : 'notifications.pushUnavailable'));
  };

  if (!open) return null;

  return createPortal(
    <div className="sheet-backdrop" role="presentation" onClick={() => void close()}>
      <div className="sheet-container push-ask" role="dialog" aria-modal="true" aria-labelledby="push-ask-title" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <span className="push-ask-icon">
          <span className="material-symbols-rounded">notifications_active</span>
        </span>
        <h2 id="push-ask-title">{t('notifications.askTitle')}</h2>
        <p>{t('notifications.askBody')}</p>
        <div className="push-ask-actions">
          <button type="button" className="primary-button" disabled={busy} onClick={() => void enable()}>
            {t('notifications.askEnable')}
          </button>
          <button type="button" className="text-button" disabled={busy} onClick={() => void close()}>
            {t('notifications.askLater')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

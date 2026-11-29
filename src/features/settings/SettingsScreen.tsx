import { useBackHandler } from '../../lib/backStack';
import { useState } from 'react';
import { IonButton, IonContent, IonHeader, IonPage, IonTitle, IonToolbar } from '@ionic/react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { getApiBaseUrl, type User } from '../../app/identity';
import { appConfig } from '../../app/config';
import logoUrl from '../../assets/logo.svg';
import { setLanguage } from '../../i18n';
import { useMoney } from '../money/store';
import {
  getDefaultAccountId,
  getDisplayPrefs,
  getMonthStartDay,
  setBengaliDigits,
  setDefaultAccountId,
  setGrouping,
  setMonthStartDay,
  type Grouping,
} from '../../lib/displayPrefs';
import { moveHomeCard, saveHomeLayout, useHomeLayout } from '../../lib/homeLayout';

export type Theme = 'system' | 'light' | 'dark';
export type Accent = 'teal' | 'ocean' | 'violet' | 'sunset' | 'forest';

export function SettingsScreen({
  theme,
  setTheme,
  accent,
  setAccent,
  user,
  onToast,
}: {
  theme: Theme;
  setTheme: (v: Theme) => void;
  accent: Accent;
  setAccent: (v: Accent) => void;
  user: User;
  onToast: (msg: string) => void;
  onLogout: () => void;
}) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();

  const accounts = useMoney((st) => st.accounts);
  const [digits, setDigits] = useState<'auto' | 'bn' | 'en'>(() => {
    const value = getDisplayPrefs().bengaliDigits;
    return value === null ? 'auto' : value ? 'bn' : 'en';
  });
  const [grouping, setGroupingState] = useState<Grouping>(() => getDisplayPrefs().grouping);
  const [monthStartDay, setMonthStartDayState] = useState<number>(getMonthStartDay);
  const [defaultAccount, setDefaultAccount] = useState<string>(() => getDefaultAccountId() ?? '');
  const homeLayout = useHomeLayout();
  const [aboutOpen, setAboutOpen] = useState(false);
  useBackHandler(aboutOpen, () => setAboutOpen(false));
  const serverUrl = getApiBaseUrl();

  function handleDigits(value: 'auto' | 'bn' | 'en') {
    setDigits(value);
    setBengaliDigits(value === 'auto' ? null : value === 'bn');
    onToast(t('settings.saved'));
  }

  function handleGrouping(value: Grouping) {
    setGroupingState(value);
    setGrouping(value);
    onToast(t('settings.saved'));
  }

  function handleMonthStartChange(day: number) {
    setMonthStartDayState(day);
    setMonthStartDay(day);
    void useMoney.getState().refresh();
    onToast(t('settings.monthStartDayUpdated', { day }));
  }

  function handleDefaultAccount(id: string) {
    setDefaultAccount(id);
    setDefaultAccountId(id || null);
    onToast(t('settings.saved'));
  }

  function handleLanguageChange(lang: 'en' | 'bn') {
    void setLanguage(lang);
  }

  async function rateApp() {
    const url = 'https://play.google.com/store/apps/details?id=com.tohobil.app';
    window.open(url, '_system');
  }

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonButton slot="start" fill="clear" aria-label={t('a11y.back')} onClick={() => navigate(-1)}>
            <span className="material-symbols-rounded">arrow_back</span>
          </IonButton>
          <IonTitle>{t('more.settings')}</IonTitle>
        </IonToolbar>
      </IonHeader>

      <IonContent className="shell-content">
        <div className="page-pad" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* User Profile Card */}
          <div
            className="surface-card"
            onClick={() => navigate('/tabs/more/profile')}
            style={{
              padding: 16,
              borderRadius: 16,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              cursor: 'pointer',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, #0d9488, #4f46e5)',
                  color: '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 20,
                  fontWeight: 600,
                }}
              >
                {user.name ? user.name.charAt(0).toUpperCase() : 'T'}
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{user.name || 'User'}</h3>
                <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--app-muted)' }}>{user.phone}</p>
              </div>
            </div>
            <span className="material-symbols-rounded" style={{ color: 'var(--app-muted)' }}>
              chevron_right
            </span>
          </div>

          {/* Core Settings Menu */}
          <div className="surface-card" style={{ borderRadius: 16, overflow: 'hidden' }}>
            {/* Security */}
            <div
              onClick={() => navigate('/tabs/more/security')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '16px 20px',
                borderBottom: '1px solid var(--app-border)',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <span className="material-symbols-rounded" style={{ color: '#6366f1', fontSize: 24 }}>
                  security
                </span>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 15 }}>{t('security.title')}</div>
                  <div style={{ fontSize: 12, color: 'var(--app-muted)' }}>{t('security.settingsSubtitle')}</div>
                </div>
              </div>
              <span className="material-symbols-rounded" style={{ color: 'var(--app-muted)' }}>
                chevron_right
              </span>
            </div>

            {/* Notifications */}
            <div
              onClick={() => navigate('/tabs/more/notifications')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '16px 20px',
                borderBottom: '1px solid var(--app-border)',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <span className="material-symbols-rounded" style={{ color: '#10b981', fontSize: 24 }}>
                  notifications
                </span>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 15 }}>{t('notifications.title')}</div>
                  <div style={{ fontSize: 12, color: 'var(--app-muted)' }}>{t('notifications.settingsSubtitle')}</div>
                </div>
              </div>
              <span className="material-symbols-rounded" style={{ color: 'var(--app-muted)' }}>
                chevron_right
              </span>
            </div>

            {/* Backup & Sync */}
            <div
              onClick={() => navigate('/tabs/more/backup')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '16px 20px',
                borderBottom: '1px solid var(--app-border)',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <span className="material-symbols-rounded" style={{ color: '#14b8a6', fontSize: 24 }}>
                  cloud_sync
                </span>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 15 }}>{t('backup.title')}</div>
                  <div style={{ fontSize: 12, color: 'var(--app-muted)' }}>{t('backup.settingsSubtitle')}</div>
                </div>
              </div>
              <span className="material-symbols-rounded" style={{ color: 'var(--app-muted)' }}>
                chevron_right
              </span>
            </div>

            {/* Storage & Vault */}
            <div
              onClick={() => navigate('/tabs/more/storage')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '16px 20px',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <span className="material-symbols-rounded" style={{ color: '#f59e0b', fontSize: 24 }}>
                  folder
                </span>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 15 }}>{t('storage.title')}</div>
                  <div style={{ fontSize: 12, color: 'var(--app-muted)' }}>{t('storage.subtitle')}</div>
                </div>
              </div>
              <span className="material-symbols-rounded" style={{ color: 'var(--app-muted)' }}>
                chevron_right
              </span>
            </div>
          </div>

          {/* Appearance & Preferences */}
          <div className="surface-card" style={{ padding: 20, borderRadius: 16 }}>
            <h3 style={{ margin: '0 0 16px', fontSize: 16, fontWeight: 600 }}>{t('settings.appearance')}</h3>

            {/* Language */}
            <div style={{ marginBottom: 18 }}>
              <p className="settings-label" style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 600 }}>
                {t('settings.language')}
              </p>
              <div className="choice-row" style={{ display: 'flex', gap: 8 }}>
                {(['en', 'bn'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    className={`choice ${i18n.language === v ? 'selected' : ''}`}
                    onClick={() => handleLanguageChange(v)}
                    style={{ flex: 1, padding: 8, fontSize: 13 }}
                  >
                    {t(v === 'en' ? 'settings.english' : 'settings.bengali')}
                  </button>
                ))}
              </div>
            </div>

            {/* Theme */}
            <div style={{ marginBottom: 18 }}>
              <p className="settings-label" style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 600 }}>
                {t('settings.theme')}
              </p>
              <div className="choice-row" style={{ display: 'flex', gap: 8 }}>
                {(['system', 'light', 'dark'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    className={`choice ${theme === v ? 'selected' : ''}`}
                    onClick={() => setTheme(v)}
                    style={{ flex: 1, padding: 8, fontSize: 13 }}
                  >
                    {t(`settings.${v}`)}
                  </button>
                ))}
              </div>
            </div>

            {/* Accent */}
            <div style={{ marginBottom: 18 }}>
              <p className="settings-label" style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 600 }}>
                {t('settings.accent')}
              </p>
              <div className="choice-row" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {(['teal', 'ocean', 'violet', 'sunset', 'forest'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    className={`choice ${accent === v ? 'selected' : ''}`}
                    onClick={() => setAccent(v)}
                    style={{ flex: 1, padding: '6px 10px', fontSize: 12, minWidth: 60 }}
                  >
                    {t(`settings.${v}`)}
                  </button>
                ))}
              </div>
            </div>

            {/* Digits */}
            <div className="settings-line">
              <div>
                <div className="settings-line-title">{t('settings.bengaliDigits')}</div>
                <div className="settings-line-sub">১২৩ / 123</div>
              </div>
              <select aria-label={t('settings.bengaliDigits')} value={digits} onChange={(e) => handleDigits(e.target.value as 'auto' | 'bn' | 'en')}>
                <option value="auto">{t('settings.followLanguage')}</option>
                <option value="bn">১২৩</option>
                <option value="en">123</option>
              </select>
            </div>

            {/* Number grouping */}
            <div className="settings-line">
              <div>
                <div className="settings-line-title">{t('settings.numberGrouping')}</div>
                <div className="settings-line-sub">{grouping === 'international' ? '125,000' : '1,25,000'}</div>
              </div>
              <select aria-label={t('settings.numberGrouping')} value={grouping} onChange={(e) => handleGrouping(e.target.value as Grouping)}>
                <option value="auto">{t('settings.groupingAuto')}</option>
                <option value="lakh">{t('settings.groupingLakh')}</option>
                <option value="international">{t('settings.groupingInternational')}</option>
              </select>
            </div>

            {/* Month Start Day */}
            <div className="settings-line">
              <div>
                <div className="settings-line-title">{t('settings.monthStartDay')}</div>
                <div className="settings-line-sub">{t('settings.monthStartDayDesc')}</div>
              </div>
              <select aria-label={t('settings.monthStartDay')} value={monthStartDay} onChange={(e) => handleMonthStartChange(parseInt(e.target.value, 10))}>
                {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            {/* Default account */}
            <div className="settings-line">
              <div>
                <div className="settings-line-title">{t('settings.defaultAccount')}</div>
                <div className="settings-line-sub">{t('settings.defaultAccountDesc')}</div>
              </div>
              <select aria-label={t('settings.defaultAccount')} value={defaultAccount} onChange={(e) => handleDefaultAccount(e.target.value)}>
                <option value="">{t('settings.lastUsed')}</option>
                {accounts.filter((a) => !a.is_archived).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name === 'cash' ? t('money.cashInHand') : a.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Home screen cards */}
          <div className="surface-card" style={{ padding: 20, borderRadius: 16 }}>
            <h3 style={{ margin: '0 0 4px', fontSize: 16, fontWeight: 600 }}>{t('settings.homeLayout')}</h3>
            <p className="settings-line-sub" style={{ margin: '0 0 8px' }}>{t('settings.homeLayoutDesc')}</p>
            {homeLayout.map((card, index) => (
              <div className="settings-line" key={card.key}>
                <div className="settings-line-title" style={{ opacity: card.hidden ? 0.5 : 1 }}>{t(`homeCards.${card.key}`)}</div>
                <div className="home-layout-actions">
                  <button type="button" className="icon-button" aria-label={t('settings.moveUp')} disabled={index === 0} onClick={() => saveHomeLayout(moveHomeCard(homeLayout, index, -1))}>
                    <span className="material-symbols-rounded">arrow_upward</span>
                  </button>
                  <button type="button" className="icon-button" aria-label={t('settings.moveDown')} disabled={index === homeLayout.length - 1} onClick={() => saveHomeLayout(moveHomeCard(homeLayout, index, 1))}>
                    <span className="material-symbols-rounded">arrow_downward</span>
                  </button>
                  <input
                    type="checkbox"
                    aria-label={t('settings.showCard', { name: t(`homeCards.${card.key}`) })}
                    checked={!card.hidden}
                    onChange={() => saveHomeLayout(homeLayout.map((c, i) => (i === index ? { ...c, hidden: !c.hidden } : c)))}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Help, legal and about */}
          <div className="surface-card settings-links">
            <button type="button" onClick={() => navigate('/tabs/more/help')}>
              <span className="material-symbols-rounded">help</span>
              <span>{t('more.help')}</span>
              <span className="material-symbols-rounded">chevron_right</span>
            </button>
            <button type="button" onClick={() => navigate('/tabs/more/feedback')}>
              <span className="material-symbols-rounded">feedback</span>
              <span>{t('more.feedback')}</span>
              <span className="material-symbols-rounded">chevron_right</span>
            </button>
            <button type="button" onClick={() => navigate('/tabs/more/support')}>
              <span className="material-symbols-rounded">support_agent</span>
              <span>{t('more.support')}</span>
              <span className="material-symbols-rounded">chevron_right</span>
            </button>
            <button type="button" onClick={() => void rateApp()}>
              <span className="material-symbols-rounded">star</span>
              <span>{t('settings.rateApp')}</span>
              <span className="material-symbols-rounded">open_in_new</span>
            </button>
            <a href={`${serverUrl}/privacy`} target="_blank" rel="noreferrer">
              <span className="material-symbols-rounded">policy</span>
              <span>{t('settings.privacyPolicy')}</span>
              <span className="material-symbols-rounded">open_in_new</span>
            </a>
            <a href={`${serverUrl}/terms`} target="_blank" rel="noreferrer">
              <span className="material-symbols-rounded">gavel</span>
              <span>{t('settings.terms')}</span>
              <span className="material-symbols-rounded">open_in_new</span>
            </a>
            <a href={`${serverUrl}/delete-account`} target="_blank" rel="noreferrer">
              <span className="material-symbols-rounded">public</span>
              <span>{t('settings.webAccountDeletion')}</span>
              <span className="material-symbols-rounded">open_in_new</span>
            </a>
            <button type="button" onClick={() => setAboutOpen(true)}>
              <span className="material-symbols-rounded">info</span>
              <span>{t('settings.aboutApp')}</span>
              <span className="material-symbols-rounded">chevron_right</span>
            </button>
          </div>
          <p className="app-credit">
            {t('settings.developedBy')} <strong>{t('settings.developerName')}</strong>
            <br />
            {t('settings.version', { version: appConfig.version })}
          </p>
        </div>
      </IonContent>

      {/* About */}
      {aboutOpen && (
        <div className="sheet-backdrop about-backdrop" role="presentation" onClick={() => setAboutOpen(false)}>
          <div className="surface-card about-card" role="dialog" aria-modal="true" aria-labelledby="about-title" onClick={(e) => e.stopPropagation()}>
            <img src={logoUrl} alt="" width={64} height={64} className="about-logo" />
            <h3 id="about-title">{t('appName')}</h3>
            <p className="about-version">{t('settings.version', { version: appConfig.version })}</p>
            <p className="about-body">{t('settings.aboutBody')}</p>
            <p className="about-credit">
              <span>{t('settings.developedBy')}</span>
              <strong>{t('settings.developerName')}</strong>
            </p>
            <button type="button" className="primary-button" style={{ width: '100%' }} onClick={() => setAboutOpen(false)}>
              {t('common.close')}
            </button>
          </div>
        </div>
      )}
    </IonPage>
  );
}

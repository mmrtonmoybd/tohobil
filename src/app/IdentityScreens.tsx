import { saveFile } from '../lib/saveFile';
import logoUrl from '../assets/logo.svg';
import { AppHeader } from '../components/AppHeader';
import { formatDate } from '../lib/dates';
import { useState, useEffect } from 'react';
import { IonButton, IonContent, IonModal, IonPage, IonSpinner } from '@ionic/react';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { SecureStorage } from '@aparajita/capacitor-secure-storage';
import { useTranslation } from 'react-i18next';
import { api, ApiError, getApiBaseUrl, type AccessCode, type User } from './identity';
import { setLanguage } from '../i18n';
import { toAsciiDigits } from '../lib/digits';
import { ALL_COUNTRIES, countryFromLocale, currencyForCountry, normalizePhone, type Country } from '../lib/phone';

function Field({
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
  helperText,
  inputMode,
  autoComplete,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
  helperText?: string;
  inputMode?: 'text' | 'numeric' | 'email' | 'tel';
  autoComplete?: string;
}) {
  return (
    <label className="identity-field">
      <span className="identity-field-label">{label}</span>
      <input
        type={type}
        inputMode={inputMode}
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="identity-input"
      />
      {helperText && <span className="identity-helper">{helperText}</span>}
    </label>
  );
}

function PasswordField({
  label,
  value,
  onChange,
  placeholder,
  helperText,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  helperText?: string;
}) {
  const [show, setShow] = useState(false);
  const { t } = useTranslation();
  return (
    <label className="identity-field">
      <span className="identity-field-label">{label}</span>
      <div className="identity-password-wrap">
        <input
          type={show ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="identity-input"
        />
        <button
          type="button"
          className="identity-eye-btn"
          onClick={() => setShow(!show)}
          aria-label={t(show ? 'identity.hidePassword' : 'identity.showPassword')}
        >
          <span className="material-symbols-rounded">
            {show ? 'visibility_off' : 'visibility'}
          </span>
        </button>
      </div>
      {helperText && <span className="identity-helper">{helperText}</span>}
    </label>
  );
}

function PhoneField({
  label,
  phone,
  onChangePhone,
  selectedCountry,
  onChangeCountry,
}: {
  label: string;
  phone: string;
  onChangePhone: (v: string) => void;
  selectedCountry: Country;
  onChangeCountry: (c: Country) => void;
}) {
  const { t, i18n } = useTranslation();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [search, setSearch] = useState('');
  const names = new Intl.DisplayNames([i18n.language], { type: 'region' });
  const countries = ALL_COUNTRIES.filter((country) => `${names.of(country.code)} ${country.name} ${country.dialCode} ${country.code}`.toLocaleLowerCase().includes(search.toLocaleLowerCase()));
  return (
    <div className="identity-field">
      <span className="identity-field-label">{label}</span>
      <div className="identity-phone-row">
        <button type="button" className="identity-country-button" onClick={() => setPickerOpen(true)} aria-label={t('identity.changeCountry', { country: names.of(selectedCountry.code), code: selectedCountry.dialCode })}>
          <span aria-hidden="true" className="identity-country-flag">{selectedCountry.flag}</span>
          <span>{selectedCountry.dialCode}</span>
          <span className="material-symbols-rounded identity-country-chevron" aria-hidden="true">expand_more</span>
        </button>
        <input
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          aria-label={label}
          value={phone}
          onChange={(e) => onChangePhone(toAsciiDigits(e.target.value))}
          placeholder={t('identity.phonePlaceholder')}
          className="identity-input identity-phone-input"
        />
      </div>
      <IonModal isOpen={pickerOpen} onDidDismiss={() => { setPickerOpen(false); setSearch(''); }} initialBreakpoint={0.85} breakpoints={[0,0.85,1]}>
        <IonContent className="identity-country-sheet"><div className="identity-country-sheet-inner"><h2>{t('identity.countryPickerTitle')}</h2><input className="identity-input" type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder={t('identity.searchCountry')} aria-label={t('identity.searchCountry')} autoFocus />
          <div className="identity-country-list">{countries.length ? countries.map(country => <button type="button" key={country.code} className="identity-country-option" onClick={() => { onChangeCountry(country); setPickerOpen(false); }}><span className="identity-country-flag" aria-hidden="true">{country.flag}</span><span className="identity-country-name">{names.of(country.code)}</span><span className="identity-country-code">{country.dialCode}</span></button>) : <p>{t('identity.noCountries')}</p>}</div>
        </div></IonContent>
      </IonModal>
    </div>
  );
}

export function IdentityScreens({
  onReady,
}: {
  onReady: (user: User, token: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const [step, setStep] = useState<'intro' | 'language' | 'login' | 'register' | 'forgot'>(() =>
    localStorage.getItem('tohobil.onboarded') ? 'login' : 'intro',
  );
  const [slide, setSlide] = useState(0);
  const [country, setCountry] = useState<Country>(() => countryFromLocale(navigator.language));
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [smsEnabled, setSmsEnabled] = useState(false);
  const [resetStage, setResetStage] = useState<'phone' | 'code'>('phone');
  const [code, setCode] = useState('');

  useEffect(() => {
    api<{ sms_enabled?: boolean }>('app/status')
      .then((status) => setSmsEnabled(status.sms_enabled === true))
      .catch(() => setSmsEnabled(false));
  }, []);

  async function submitReset() {
    setBusy(true);
    setError('');
    setInfo('');
    try {
      const fullPhone = formatFullPhone(phone);
      if (resetStage === 'phone') {
        await api('auth/otp/send', { method: 'POST', body: JSON.stringify({ phone: fullPhone, purpose: 'reset' }) });
        setResetStage('code');
        setInfo(t('identity.codeSent'));
        return;
      }
      if (password.length < 10) throw new ApiError('VALIDATION_ERROR', t('identity.passwordHint'));
      if (password !== confirm) throw new ApiError('PASSWORD_MISMATCH', t('identity.passwordMismatch'));
      await api('auth/password/reset', {
        method: 'POST',
        body: JSON.stringify({ phone: fullPhone, code: toAsciiDigits(code).trim(), password }),
      });
      setStep('login');
      setResetStage('phone');
      setCode('');
      setPassword('');
      setConfirm('');
      setInfo(t('identity.resetDone'));
    } catch (e) {
      if (e instanceof ApiError && e.code === 'OFFLINE') setError(t('identity.offlineNotice'));
      else if (e instanceof ApiError && e.code === 'INVALID_CODE') setError(t('identity.invalidCode'));
      else setError(e instanceof ApiError ? e.message : t('identity.genericError'));
    } finally {
      setBusy(false);
    }
  }

  const formatFullPhone = (p: string) => {
    const normalized = normalizePhone(p, country.code);
    if (!normalized?.isValid) throw new ApiError('INVALID_PHONE', t('identity.invalidPhone'));
    return normalized.e164;
  };

  async function submitAuth() {
    setBusy(true);
    setError('');
    setInfo('');
    try {
      const fullPhone = formatFullPhone(phone);
      if (step === 'register') {
        if (!name.trim()) throw new ApiError('VALIDATION_ERROR', t('identity.name') + ' required');
        if (password.length < 10) throw new ApiError('VALIDATION_ERROR', t('identity.passwordHint'));
        if (password !== confirm) throw new ApiError('PASSWORD_MISMATCH', t('identity.passwordMismatch'));
        if (!terms) throw new ApiError('VALIDATION_ERROR', t('identity.acceptTerms'));
      }

      const endpoint = step === 'register' ? 'auth/register' : 'auth/login';
      const body = {
        name: name.trim(),
        phone: fullPhone,
        password,
        accept_terms: terms,
        country: country.code,
        currency: currencyForCountry(country.code),
        language: i18n.language === 'bn' ? 'bn' : 'en',
      };

      const response = await api<{ user: User; token: string }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(body),
      });

      localStorage.setItem('tohobil.onboarded', '1');
      onReady(response.user, response.token);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'OFFLINE') {
        setError(t('identity.offlineNotice'));
      } else {
        setError(e instanceof ApiError ? e.message : t('identity.genericError'));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <IonPage>
      <IonContent className="identity-content" fullscreen>
        <div className="identity-container">
          {step === 'intro' ? (
            <div className="auth-screen onboarding">
              <header className="auth-hero onboarding-hero">
                {slide === 0 ? (
                  <img className="onboarding-logo" src={logoUrl} alt="" width={120} height={120} />
                ) : (
                  <div className={`onboarding-illustration slide-${slide}`}>
                    <span className="material-symbols-rounded">{slide === 1 ? 'trending_up' : 'handshake'}</span>
                  </div>
                )}
              </header>
              <div className="auth-sheet onboarding-sheet">
                <div className="onboarding-indicators" role="tablist" aria-label={t('identity.slides')}>
                  {[0, 1, 2].map((idx) => (
                    <button
                      type="button"
                      key={idx}
                      role="tab"
                      aria-selected={idx === slide}
                      aria-label={t('identity.slideN', { n: idx + 1 })}
                      className={`indicator-dot ${idx === slide ? 'active' : ''}`}
                      onClick={() => setSlide(idx)}
                    />
                  ))}
                </div>
                <h2>{t(`identity.slide${slide + 1}Title`)}</h2>
                <p className="onboarding-text">{t(`identity.slide${slide + 1}Body`)}</p>
                <button
                  type="button"
                  className="auth-primary"
                  onClick={() => {
                    if (slide < 2) setSlide(slide + 1);
                    else setStep('language');
                  }}
                >
                  {t(slide < 2 ? 'identity.next' : 'identity.getStarted')}
                </button>
                {slide < 2 && (
                  <button type="button" className="auth-link onboarding-skip" onClick={() => setStep('language')}>
                    {t('identity.skip')}
                  </button>
                )}
              </div>
            </div>
          ) : step === 'language' ? (
            <div className="auth-screen compact">
              <header className="auth-hero">
                <img className="auth-logo" src={logoUrl} alt="" width={44} height={44} />
                <h1>{t('appName')}</h1>
              </header>
              <div className="auth-sheet">
                <h2 className="onboarding-title">{t('identity.chooseLanguage')}</h2>
                <div className="language-choice-grid">
                  <button
                    type="button"
                    className={`lang-card ${i18n.language === 'en' ? 'selected' : ''}`}
                    aria-pressed={i18n.language === 'en'}
                    onClick={() => void setLanguage('en')}
                  >
                    <span className="lang-title">{t('settings.english')}</span>
                    <span className="lang-sub">{t('identity.englishDescription')}</span>
                  </button>
                  <button
                    type="button"
                    className={`lang-card ${i18n.language === 'bn' ? 'selected' : ''}`}
                    aria-pressed={i18n.language === 'bn'}
                    onClick={() => void setLanguage('bn')}
                  >
                    <span className="lang-title">{t('settings.bengali')}</span>
                    <span className="lang-sub">{t('identity.bengaliDescription')}</span>
                  </button>
                </div>
                <button type="button" className="auth-primary" onClick={() => setStep('login')}>
                  {t('identity.continue')}
                </button>
              </div>
            </div>
          ) : (
            <div className={`auth-screen ${step === 'login' ? '' : 'compact'}`}>
              <header className="auth-hero">
                <img className="auth-logo" src={logoUrl} alt="" width={64} height={64} />
                <h1>{t('appName')}</h1>
                <p>{t('tagline')}</p>
              </header>

              <form
                className="auth-sheet"
                noValidate
                onSubmit={(e) => {
                  e.preventDefault();
                  if (step === 'forgot') void submitReset();
                  else void submitAuth();
                }}
              >
                {step === 'forgot' ? (
                  <div className="auth-sheet-head">
                    <button
                      type="button"
                      className="auth-back"
                      aria-label={t('identity.backToLogin')}
                      onClick={() => {
                        setError('');
                        setInfo('');
                        setStep('login');
                      }}
                    >
                      <span className="material-symbols-rounded">arrow_back</span>
                    </button>
                    <div>
                      <h2>{t('identity.forgotTitle')}</h2>
                      <p>{t(resetStage === 'phone' ? 'identity.resetLead' : 'identity.resetCodeLead')}</p>
                    </div>
                  </div>
                ) : (
                  <div className="auth-tabs" role="tablist" aria-label={t('appName')}>
                    {(['login', 'register'] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        role="tab"
                        aria-selected={step === tab}
                        className={step === tab ? 'active' : ''}
                        onClick={() => {
                          setError('');
                          setInfo('');
                          setStep(tab);
                        }}
                      >
                        {t(`identity.${tab}Title`)}
                      </button>
                    ))}
                  </div>
                )}

                {info && <p className="identity-info-banner" role="status">{info}</p>}
                {error && <p role="alert" className="identity-error-banner">{error}</p>}

                {step === 'register' && (
                  <Field
                    label={t('identity.name')}
                    value={name}
                    onChange={setName}
                    placeholder={t('identity.namePlaceholder')}
                    autoComplete="name"
                  />
                )}

                {step === 'forgot' && !smsEnabled ? (
                  <p className="section-note">{t('identity.resetUnavailable')}</p>
                ) : (
                  <PhoneField
                    label={t('identity.phone')}
                    phone={phone}
                    onChangePhone={setPhone}
                    selectedCountry={country}
                    onChangeCountry={setCountry}
                  />
                )}

                {step === 'forgot' && smsEnabled && resetStage === 'code' && (
                  <>
                    <Field
                      label={t('identity.codeLabel')}
                      value={code}
                      onChange={setCode}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                    />
                    <PasswordField
                      label={t('identity.newPassword')}
                      value={password}
                      onChange={setPassword}
                      helperText={t('identity.passwordHint')}
                    />
                    <PasswordField label={t('identity.confirmPassword')} value={confirm} onChange={setConfirm} />
                  </>
                )}

                {(step === 'login' || step === 'register') && (
                  <PasswordField
                    label={t('identity.password')}
                    value={password}
                    onChange={setPassword}
                    helperText={step === 'register' ? t('identity.passwordHint') : undefined}
                  />
                )}

                {step === 'login' && smsEnabled && (
                  <button
                    type="button"
                    className="auth-link auth-forgot"
                    onClick={() => {
                      setError('');
                      setInfo('');
                      setResetStage('phone');
                      setStep('forgot');
                    }}
                  >
                    {t('identity.forgotPassword')}
                  </button>
                )}

                {step === 'register' && (
                  <>
                    <PasswordField label={t('identity.confirmPassword')} value={confirm} onChange={setConfirm} />
                    <label className="identity-check">
                      <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
                      <span>{t('identity.acceptTerms')}</span>
                    </label>
                  </>
                )}

                {(step !== 'forgot' || smsEnabled) && (
                  <button type="submit" className="auth-primary" disabled={busy}>
                    {busy ? (
                      <IonSpinner name="dots" />
                    ) : step === 'forgot' ? (
                      t(resetStage === 'phone' ? 'identity.sendCode' : 'identity.resetAction')
                    ) : (
                      t(`identity.${step}Action`)
                    )}
                  </button>
                )}

                {step !== 'forgot' && (
                  <p className="auth-switch">
                    {t(step === 'login' ? 'identity.noAccount' : 'identity.haveAccount')}{' '}
                    <button
                      type="button"
                      className="auth-link"
                      onClick={() => {
                        setError('');
                        setInfo('');
                        setStep(step === 'login' ? 'register' : 'login');
                      }}
                    >
                      {t(step === 'login' ? 'identity.registerTitle' : 'identity.loginTitle')}
                    </button>
                  </p>
                )}
                <p className="app-credit auth-credit">
                  {t('settings.developedBy')} <strong>{t('settings.developerName')}</strong>
                </p>
              </form>
            </div>
          )}
        </div>
      </IonContent>
    </IonPage>
  );
}

export function AccessScreen({
  code,
  reason,
  onRetry,
}: {
  code: AccessCode;
  reason: string;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  const iconName =
    code === 'UPDATE_REQUIRED'
      ? 'sync_alt'
      : code === 'MAINTENANCE'
        ? 'build'
        : 'cancel';

  return (
    <IonPage>
      <IonContent className="identity-content" fullscreen>
        <div className="identity-container">
          <div className="identity-card access-card">
            <div className={`access-icon-wrap access-${code.toLowerCase()}`}>
              <span className="material-symbols-rounded">{iconName}</span>
            </div>
            <h1>{t(`identity.access.${code}`)}</h1>
            <p className="access-reason">{reason || t(`identity.accessBody.${code}`)}</p>

            <div className="access-actions">
              {code === 'UPDATE_REQUIRED' ? (
                <IonButton
                  expand="block"
                  className="brand-btn"
                  href="https://play.google.com/store/apps/details?id=com.tohobil.app"
                >
                  {t('identity.update')}
                </IonButton>
              ) : (
                <IonButton
                  expand="block"
                  className="brand-btn"
                  href="mailto:support@tohobil.app?subject=Account%20Support%20Request"
                >
                  {t('identity.contactSupport')}
                </IonButton>
              )}
              <IonButton fill="clear" expand="block" onClick={onRetry}>
                {t('identity.retry')}
              </IonButton>
            </div>
          </div>
        </div>
      </IonContent>
    </IonPage>
  );
}

/** Phone verification and phone change. Shown only when the server's SMS system is on. */
function PhoneCodeCard({ user, onUpdate }: { user: User; onUpdate: (u: User) => void }) {
  const { t } = useTranslation();
  const [enabled, setEnabled] = useState(false);
  const [mode, setMode] = useState<'idle' | 'verify' | 'change-phone' | 'change-code'>('idle');
  const [country, setCountry] = useState<Country>(() => countryFromLocale(navigator.language));
  const [newPhone, setNewPhone] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    api<{ sms_enabled?: boolean }>('app/status')
      .then((status) => setEnabled(status.sms_enabled === true))
      .catch(() => setEnabled(false));
  }, []);

  if (!enabled) return null;

  const fullNewPhone = () => {
    const normalized = normalizePhone(newPhone, country.code);
    if (!normalized?.isValid) throw new ApiError('INVALID_PHONE', t('identity.invalidPhone'));
    return normalized.e164;
  };

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage('');
    try {
      await action();
    } catch (e) {
      setMessage(e instanceof ApiError && e.code === 'INVALID_CODE' ? t('identity.invalidCode') : e instanceof ApiError ? e.message : t('identity.genericError'));
    } finally {
      setBusy(false);
    }
  }

  const reset = () => {
    setMode('idle');
    setCode('');
    setPassword('');
    setNewPhone('');
  };

  return (
    <div className="identity-card">
      <h3>{t('identity.phone')}</h3>
      <p className="section-note">
        {user.phone} · {user.phone_verified_at ? t('identity.phoneVerified') : t('identity.phoneNotVerified')}
      </p>
      {message && <p role="alert" className="identity-error-banner">{message}</p>}
      {mode === 'idle' && (
        <div className="identity-btn-col">
          {!user.phone_verified_at && (
            <IonButton
              expand="block"
              fill="outline"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await api('auth/otp/send', { method: 'POST', body: JSON.stringify({ phone: user.phone, purpose: 'verify' }) });
                  setMode('verify');
                })
              }
            >
              {t('identity.verifyPhone')}
            </IonButton>
          )}
          <IonButton expand="block" fill="outline" onClick={() => setMode('change-phone')}>
            {t('identity.changePhone')}
          </IonButton>
        </div>
      )}
      {mode === 'verify' && (
        <>
          <Field label={t('identity.codeLabel')} value={code} onChange={setCode} inputMode="numeric" autoComplete="one-time-code" />
          <IonButton
            expand="block"
            className="brand-btn"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await api('auth/otp/verify', { method: 'POST', body: JSON.stringify({ code: toAsciiDigits(code).trim() }) });
                onUpdate({ ...user, phone_verified_at: new Date().toISOString() });
                reset();
              })
            }
          >
            {t('identity.confirmCode')}
          </IonButton>
        </>
      )}
      {mode === 'change-phone' && (
        <>
          <PhoneField label={t('identity.newPhone')} phone={newPhone} onChangePhone={setNewPhone} selectedCountry={country} onChangeCountry={setCountry} />
          <PasswordField label={t('identity.password')} value={password} onChange={setPassword} />
          <IonButton
            expand="block"
            className="brand-btn"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await api('me/phone/change', { method: 'POST', body: JSON.stringify({ new_phone: fullNewPhone(), password }) });
                setMode('change-code');
              })
            }
          >
            {t('identity.sendCode')}
          </IonButton>
        </>
      )}
      {mode === 'change-code' && (
        <>
          <p className="section-note">{t('identity.codeSentTo', { phone: newPhone })}</p>
          <Field label={t('identity.codeLabel')} value={code} onChange={setCode} inputMode="numeric" autoComplete="one-time-code" />
          <IonButton
            expand="block"
            className="brand-btn"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                const res = await api<{ user: User }>('me/phone/change', {
                  method: 'POST',
                  body: JSON.stringify({ new_phone: fullNewPhone(), code: toAsciiDigits(code).trim() }),
                });
                onUpdate({ ...user, ...res.user });
                reset();
              })
            }
          >
            {t('identity.confirmCode')}
          </IonButton>
        </>
      )}
      {mode !== 'idle' && (
        <IonButton expand="block" fill="clear" onClick={reset}>
          {t('common.cancel')}
        </IonButton>
      )}
    </div>
  );
}

export function ProfileScreen({
  user,
  onUpdate,
  onLogout,
}: {
  user: User;
  onUpdate: (u: User) => void;
  onLogout: () => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<User>(user);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [sessions, setSessions] = useState<
    Array<{
      id: number;
      model: string | null;
      platform: string | null;
      app_version: string | null;
      last_used_at: string | null;
      is_current?: boolean;
    }>
  >([]);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [deletePass, setDeletePass] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    void api<{ sessions: typeof sessions }>('me/sessions')
      .then((res) => setSessions(res.sessions || []))
      .catch(() => {});
  }, []);

  function edit(key: keyof User, value: string) {
    setDraft({ ...draft, [key]: value });
  }

  async function saveProfile() {
    setBusy(true);
    setError('');
    setInfo('');
    try {
      const result = await api<{ user: User }>('me', {
        method: 'PUT',
        body: JSON.stringify(draft),
      });
      onUpdate(result.user);
      await SecureStorage.removeItem('tohobil.profile.pending');
      setInfo(t('identity.profileSaved'));
    } catch (e) {
      if (e instanceof ApiError && e.code === 'OFFLINE') {
        await SecureStorage.setItem('tohobil.profile.pending', JSON.stringify(draft));
        onUpdate(draft);
        setInfo(t('identity.savedOffline'));
      } else {
        setError(e instanceof ApiError ? e.message : t('identity.genericError'));
      }
    } finally {
      setBusy(false);
    }
  }

  async function pickPhoto() {
    try {
      const image = await Camera.getPhoto({
        quality: 85,
        allowEditing: true,
        resultType: CameraResultType.Uri,
        source: CameraSource.Prompt,
        width: 512,
        height: 512,
      });
      if (!image.webPath) return;
      const blob = await (await fetch(image.webPath)).blob();
      const form = new FormData();
      form.append('photo', blob, 'avatar.jpg');
      const res = await api<{ photo_path: string }>('me/avatar', {
        method: 'POST',
        body: form,
      });
      const updated = { ...draft, photo_path: res.photo_path };
      setDraft(updated);
      onUpdate(updated);
      setInfo(t('identity.photoSaved'));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('identity.genericError'));
    }
  }

  async function changePassword() {
    if (newPassword.length < 10) {
      setError(t('identity.passwordHint'));
      return;
    }
    setBusy(true);
    setError('');
    setInfo('');
    try {
      await api('auth/password/change', {
        method: 'POST',
        body: JSON.stringify({ old_password: oldPassword, new_password: newPassword }),
      });
      setOldPassword('');
      setNewPassword('');
      setInfo(t('identity.passwordChanged'));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('identity.genericError'));
    } finally {
      setBusy(false);
    }
  }

  async function revokeSession(id: number) {
    try {
      await api(`me/sessions/${id}`, { method: 'DELETE' });
      setSessions((prev) => prev.filter((s) => s.id !== id));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('identity.genericError'));
    }
  }

  async function revokeAllOthers() {
    try {
      await api('me/sessions/all', { method: 'DELETE' });
      setSessions((prev) => prev.filter((s) => s.is_current));
      setInfo(t('identity.logoutOtherSessions'));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('identity.genericError'));
    }
  }

  async function exportData() {
    try {
      const data = await api<object>('me/export');
      await saveFile(`tohobil-data-${Date.now()}.json`, JSON.stringify(data, null, 2), 'application/json');
      setInfo(t('identity.dataExported'));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('identity.genericError'));
    }
  }

  async function deleteAccount() {
    if (!deletePass) return;
    setBusy(true);
    setError('');
    try {
      await api('me', {
        method: 'DELETE',
        body: JSON.stringify({ password: deletePass }),
      });
      onLogout();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('identity.genericError'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <IonPage>
      <AppHeader title={t('identity.profile')} />
      <IonContent className="shell-content profile-content">
        <div className="identity-container profile-container">
          <div className="profile-header-card">
            <div className="profile-avatar-wrap">
              {draft.photo_path ? (
                <img
                  src={`${getApiBaseUrl()}/api/v1/me/avatar`}
                  alt={draft.name}
                  className="profile-avatar-img"
                  onError={(e) => {
                    (e.target as HTMLElement).style.display = 'none';
                  }}
                />
              ) : (
                <div className="profile-avatar-initials">
                  {draft.name ? draft.name.charAt(0).toUpperCase() : 'T'}
                </div>
              )}
              <button
                type="button"
                className="profile-photo-change-btn"
                onClick={() => void pickPhoto()}
                aria-label={t('identity.changePhoto')}
              >
                <span className="material-symbols-rounded">edit</span>
              </button>
            </div>
            <h2>{draft.name}</h2>
            <p className="profile-phone-badge">{draft.phone}</p>
          </div>

          {info && <p className="identity-info-banner">{info}</p>}
          {error && <p role="alert" className="identity-error-banner">{error}</p>}

          <PhoneCodeCard user={draft} onUpdate={(u) => { setDraft(u); onUpdate(u); }} />

          <div className="identity-card">
            <h3>{t('identity.profile')}</h3>
            <Field
              label={t('identity.name')}
              value={draft.name}
              onChange={(v) => edit('name', v)}
            />
            <Field
              label={t('identity.email')}
              value={draft.email ?? ''}
              onChange={(v) => edit('email', v)}
              type="email"
            />
            <Field
              label={t('identity.occupation')}
              value={draft.occupation ?? ''}
              onChange={(v) => edit('occupation', v)}
            />
            <Field
              label={t('identity.birth_date')}
              value={draft.birth_date ?? ''}
              onChange={(v) => edit('birth_date', v)}
              type="date"
            />
            <Field
              label={t('identity.city')}
              value={draft.city ?? ''}
              onChange={(v) => edit('city', v)}
            />
            <label className="identity-field">
              <span className="identity-field-label">{t('identity.country')}</span>
              <select
                className="identity-input"
                value={draft.country}
                onChange={(e) => edit('country', e.target.value)}
              >
                {ALL_COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.flag} {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="identity-field">
              <span className="identity-field-label">{t('identity.currency')}</span>
              <select
                className="identity-input"
                value={draft.currency}
                onChange={(e) => edit('currency', e.target.value)}
              >
                <option value="BDT">BDT (৳) — Bangladeshi Taka</option>
                <option value="USD">USD ($) — US Dollar</option>
                <option value="EUR">EUR (€) — Euro</option>
                <option value="GBP">GBP (£) — British Pound</option>
                <option value="SAR">SAR (﷼) — Saudi Riyal</option>
                <option value="AED">AED (د.إ) — UAE Dirham</option>
                <option value="INR">INR (₹) — Indian Rupee</option>
                <option value="MYR">MYR (RM) — Malaysian Ringgit</option>
                <option value="SGD">SGD (S$) — Singapore Dollar</option>
              </select>
            </label>
            <label className="identity-field">
              <span className="identity-field-label">{t('settings.language')}</span>
              <select
                className="identity-input"
                value={draft.language}
                onChange={(e) => {
                  const val = e.target.value as 'en' | 'bn';
                  edit('language', val);
                  void setLanguage(val);
                }}
              >
                <option value="en">English</option>
                <option value="bn">বাংলা</option>
              </select>
            </label>
            <IonButton
              expand="block"
              disabled={busy}
              className="brand-btn"
              onClick={() => void saveProfile()}
            >
              {busy ? <IonSpinner name="dots" /> : t('money.save')}
            </IonButton>
          </div>

          <div className="identity-card">
            <h3>{t('identity.changePhone')}</h3>
            <p className="section-note">{draft.phone}</p>
            <p className="section-note">{t('identity.phoneChangeUnavailable')}</p>
          </div>

          <div className="identity-card">
            <h3>{t('identity.changePassword')}</h3>
            <PasswordField
              label={t('identity.currentPassword')}
              value={oldPassword}
              onChange={setOldPassword}
            />
            <PasswordField
              label={t('identity.newPassword')}
              value={newPassword}
              onChange={setNewPassword}
              helperText={t('identity.passwordHint')}
            />
            <IonButton
              expand="block"
              disabled={busy || !oldPassword || !newPassword}
              onClick={() => void changePassword()}
            >
              {t('identity.changePassword')}
            </IonButton>
          </div>

          <div className="identity-card">
            <div className="card-title-row">
              <h3>{t('identity.sessions')}</h3>
              {sessions.length > 1 && (
                <IonButton
                  fill="clear"
                  size="small"
                  onClick={() => void revokeAllOthers()}
                >
                  {t('identity.logoutOtherSessions')}
                </IonButton>
              )}
            </div>
            <div className="sessions-list">
              {sessions.map((s) => (
                <div key={s.id} className="session-item">
                  <div className="session-info">
                    <span className="session-device">
                      {s.model || s.platform || t('identity.unknownDevice')}
                    </span>
                    {s.is_current && (
                      <span className="current-badge">{t('identity.currentDevice')}</span>
                    )}
                    <span className="session-time">
                      {s.last_used_at ? formatDate(s.last_used_at) : ''}
                    </span>
                  </div>
                  {!s.is_current && (
                    <IonButton
                      fill="clear"
                      color="danger"
                      size="small"
                      onClick={() => void revokeSession(s.id)}
                    >
                      {t('identity.revoke')}
                    </IonButton>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="identity-card">
            <h3>{t('more.settings')}</h3>
            <IonButton fill="outline" expand="block" onClick={() => void exportData()}>
              <span className="material-symbols-rounded icon-pad">download</span>
              {t('identity.downloadData')}
            </IonButton>

            {!confirmDelete ? (
              <IonButton
                fill="clear"
                color="danger"
                expand="block"
                onClick={() => setConfirmDelete(true)}
              >
                <span className="material-symbols-rounded icon-pad">delete</span>
                {t('identity.deleteAccount')}
              </IonButton>
            ) : (
              <div className="delete-confirm-box">
                <p className="delete-warn-text">{t('identity.deleteAccountConfirm')}</p>
                <PasswordField
                  label={t('identity.enterPasswordToDelete')}
                  value={deletePass}
                  onChange={setDeletePass}
                />
                <div className="delete-actions">
                  <IonButton
                    color="danger"
                    disabled={busy || !deletePass}
                    onClick={() => void deleteAccount()}
                  >
                    {t('identity.deleteAccount')}
                  </IonButton>
                  <IonButton
                    fill="clear"
                    onClick={() => {
                      setConfirmDelete(false);
                      setDeletePass('');
                    }}
                  >
                    {t('identity.cancel')}
                  </IonButton>
                </div>
              </div>
            )}
          </div>

          <div className="profile-logout-wrap">
            <IonButton expand="block" color="danger" fill="outline" onClick={onLogout}>
              {t('identity.logout')}
            </IonButton>
          </div>
        </div>
      </IonContent>
    </IonPage>
  );
}

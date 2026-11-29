import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './en.json';
import bn from './bn.json';
import { getDisplayPrefs } from '../lib/displayPrefs';
const saved = localStorage.getItem('tohobil.language');
const language =
  saved === 'en' || saved === 'bn'
    ? saved
    : navigator.language.toLowerCase().startsWith('bn')
      ? 'bn'
      : 'en';
// Numbers inside Bangla sentences ("3টি") follow the digit setting like money does.
const digitsProcessor = {
  type: 'postProcessor' as const,
  name: 'localDigits',
  process(value: string, _key: string | string[], _options: unknown, translator: { language?: string }) {
    const lng = translator?.language ?? i18n.language;
    const bengali = getDisplayPrefs().bengaliDigits ?? lng === 'bn';
    return bengali ? value.replace(/[0-9]/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]) : value;
  },
};
void i18n.use(initReactI18next).use(digitsProcessor).init({
  resources: { en: { translation: en }, bn: { translation: bn } },
  postProcess: ['localDigits'],
  lng: language,
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  react: { useSuspense: false },
});
document.documentElement.lang = language;
document.title = i18n.t('appName');
export async function setLanguage(value: 'en' | 'bn') {
  await i18n.changeLanguage(value);
  localStorage.setItem('tohobil.language', value);
  document.documentElement.lang = value;
  document.title = i18n.t('appName');
  void import('../lib/push').then(({ switchPushLanguage }) => switchPushLanguage(value)).catch(() => {});
}
export default i18n;

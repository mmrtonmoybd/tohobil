import i18n from 'i18next';

function locale(): string {
  return i18n.language === 'bn' ? 'bn-BD' : 'en-GB';
}

function toDate(value: number | string | Date): Date {
  // Server timestamps arrive as "YYYY-MM-DD HH:MM:SS"; Safari needs the T.
  return value instanceof Date ? value : new Date(typeof value === 'string' ? value.replace(' ', 'T') : value);
}

export function formatDate(value: number | string | Date): string {
  return toDate(value).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatTime(value: number | string | Date): string {
  return toDate(value).toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit' });
}

export function formatDateTime(value: number | string | Date): string {
  return `${formatDate(value)}, ${formatTime(value)}`;
}

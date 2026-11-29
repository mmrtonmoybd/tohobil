/**
 * Number display settings chosen in Settings. Read synchronously by the money
 * formatter, so they live in localStorage rather than async Preferences.
 */
export type Grouping = 'auto' | 'lakh' | 'international';

export type DisplayPrefs = {
  /** null follows the language: Bengali digits in Bangla, ASCII otherwise. */
  bengaliDigits: boolean | null;
  grouping: Grouping;
};

const DIGITS_KEY = 'tohobil.bengali_digits';
const GROUPING_KEY = 'tohobil.number_grouping';
const MONTH_START_KEY = 'tohobil.month_start_day';
const DEFAULT_ACCOUNT_KEY = 'tohobil.default_account';

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // The choice applies until the app restarts.
  }
}

export function getDisplayPrefs(): DisplayPrefs {
  const digits = read(DIGITS_KEY);
  const grouping = read(GROUPING_KEY);
  return {
    bengaliDigits: digits === 'true' ? true : digits === 'false' ? false : null,
    grouping: grouping === 'lakh' || grouping === 'international' ? grouping : 'auto',
  };
}

export function setBengaliDigits(value: boolean | null): void {
  write(DIGITS_KEY, value === null ? null : String(value));
}

export function setGrouping(value: Grouping): void {
  write(GROUPING_KEY, value === 'auto' ? null : value);
}

/** Day of the month that a budget/report month starts on (1-28). */
export function getMonthStartDay(): number {
  const day = Number.parseInt(read(MONTH_START_KEY) ?? '1', 10);
  return Number.isInteger(day) && day >= 1 && day <= 28 ? day : 1;
}

export function setMonthStartDay(day: number): void {
  write(MONTH_START_KEY, String(Math.min(28, Math.max(1, Math.trunc(day)))));
}

export function getDefaultAccountId(): string | null {
  return read(DEFAULT_ACCOUNT_KEY);
}

export function setDefaultAccountId(id: string | null): void {
  write(DEFAULT_ACCOUNT_KEY, id);
}

/** The [start, end) of the money month that contains `now`. */
export function monthRange(now: Date, startDay = getMonthStartDay()): { from: number; to: number } {
  const y = now.getFullYear();
  const m = now.getMonth();
  const startMonth = now.getDate() >= startDay ? m : m - 1;
  return {
    from: new Date(y, startMonth, startDay).getTime(),
    to: new Date(y, startMonth + 1, startDay).getTime(),
  };
}

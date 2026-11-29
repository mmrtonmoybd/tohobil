import type { useMoney } from '../money/store';

export const SETUP_DONE_KEY = 'tohobil.setup.done';

function setupDone(): boolean {
  try {
    return localStorage.getItem(SETUP_DONE_KEY) === '1';
  } catch {
    return true;
  }
}

/** True for a brand-new book: one empty cash account, nothing recorded yet. */
export function needsQuickSetup(state: ReturnType<typeof useMoney.getState>): boolean {
  if (setupDone() || !state.bookId) return false;
  const live = state.accounts.filter((a) => !a.is_archived);
  return (
    live.length <= 1 &&
    live.every((a) => a.opening_balance === 0) &&
    state.transactions.length === 0 &&
    state.debts.length === 0
  );
}

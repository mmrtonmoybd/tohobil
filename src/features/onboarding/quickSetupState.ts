import type { useMoney } from '../money/store';

export const SETUP_DONE_KEY = 'tohobil.setup.done';

function setupDone(): boolean {
  try {
    return localStorage.getItem(SETUP_DONE_KEY) === '1';
  } catch {
    return true;
  }
}

// Once shown, setup stays open until finished or skipped, even if a sync
// refresh briefly changes the book while the person is typing.
let shown = false;

/** True for a brand-new book: one empty cash account, nothing recorded yet. */
export function needsQuickSetup(state: ReturnType<typeof useMoney.getState>): boolean {
  if (setupDone()) return false;
  if (shown) return true;
  if (!state.ready || !state.bookId) return false;
  const live = state.accounts.filter((a) => !a.is_archived);
  shown =
    live.length <= 1 &&
    live.every((a) => a.opening_balance === 0) &&
    state.transactions.length === 0 &&
    state.debts.length === 0;
  return shown;
}

/** Called on logout so the next account on this phone gets its own setup. */
export function resetQuickSetup(): void {
  shown = false;
  try {
    localStorage.removeItem(SETUP_DONE_KEY);
    localStorage.removeItem('tohobil.currency');
  } catch {
    // Nothing to clear.
  }
}

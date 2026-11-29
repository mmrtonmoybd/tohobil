import type { TransactionRow } from '../db/types';
import { destinationMinor } from './currency';

export function isDebtActivity(row: TransactionRow): boolean {
  return row.debt_id !== null;
}
export function activityCashDelta(row: TransactionRow): number {
  if (row.type === 'income') return row.amount;
  if (row.type === 'expense') return -row.amount;
  if (!row.account_id) return 0;
  if (row.type === 'borrow' || row.type === 'collect') return row.amount;
  if (row.type === 'lend' || row.type === 'repay') return -row.amount;
  return 0;
}

/** How one record moved a single account's balance, in that account's currency. */
export function accountDelta(row: TransactionRow, accountId: string, accountCurrency: string): number {
  if (row.type === 'transfer') {
    if (row.account_id === accountId) return -(row.amount + (row.fee ?? 0));
    if (row.to_account_id === accountId)
      return destinationMinor(row.amount, row.currency, accountCurrency, row.exchange_rate);
    return 0;
  }
  return row.account_id === accountId ? activityCashDelta(row) : 0;
}

export type StatementLine = { row: TransactionRow; delta: number; balanceAfter: number };

/**
 * Newest-first statement with the balance after each record, worked
 * backwards from today's balance so it always ends at the real figure.
 */
export function buildStatement(
  rows: TransactionRow[],
  accountId: string,
  accountCurrency: string,
  currentBalance: number,
): StatementLine[] {
  let balance = currentBalance;
  return rows.map((row) => {
    const delta = accountDelta(row, accountId, accountCurrency);
    const line = { row, delta, balanceAfter: balance };
    balance -= delta;
    return line;
  });
}

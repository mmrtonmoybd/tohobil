import { describe, expect, it } from 'vitest';
import { buildStatement } from './activity';
import type { TransactionRow } from '../db/types';

const row = (over: Partial<TransactionRow>): TransactionRow =>
  ({ id: 'x', type: 'expense', amount: 0, fee: 0, currency: 'BDT', account_id: 'a', to_account_id: null, exchange_rate: null, debt_id: null, ...over }) as TransactionRow;

describe('account statement', () => {
  it('walks back from the current balance', () => {
    const lines = buildStatement(
      [
        row({ id: '3', type: 'expense', amount: 500 }),
        row({ id: '2', type: 'transfer', amount: 1000, fee: 20, to_account_id: 'b' }),
        row({ id: '1', type: 'income', amount: 5000 }),
      ],
      'a',
      'BDT',
      3480,
    );
    expect(lines.map((l) => [l.delta, l.balanceAfter])).toEqual([
      [-500, 3480],
      [-1020, 3980],
      [5000, 5000],
    ]);
  });

  it('credits the receiving side of a transfer', () => {
    const [line] = buildStatement([row({ type: 'transfer', amount: 1000, fee: 20, account_id: 'b', to_account_id: 'a' })], 'a', 'BDT', 1000);
    expect(line.delta).toBe(1000);
  });
});

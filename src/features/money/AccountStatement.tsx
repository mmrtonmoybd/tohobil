import { useBackHandler } from '../../lib/backStack';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import type { Account, TransactionRow } from '../../db/types';
import { listTransactions, reconcileAccount } from '../../db/repository';
import { buildStatement, isDebtActivity } from '../../lib/activity';
import { formatMinor, parseMinor } from '../../lib/money';
import { formatDate } from '../../lib/dates';
import { useMoney } from './store';

/** Account statement with a running balance, and "Actual balance is X" reconcile. */
export function AccountStatement({
  account,
  balance,
  onClose,
  onToast,
}: {
  account: Account;
  balance: number;
  onClose: () => void;
  onToast: (message: string) => void;
}) {
  const { t, i18n } = useTranslation();
  useBackHandler(true, onClose);
  const bookId = useMoney((s) => s.bookId);
  const refresh = useMoney((s) => s.refresh);
  const [rows, setRows] = useState<TransactionRow[] | null>(null);
  const [actual, setActual] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const money = (value: number) => formatMinor(value, account.currency, i18n.language);

  useEffect(() => {
    if (!bookId) return;
    let active = true;
    void listTransactions({ bookId, accountId: account.id, limit: 200 }).then((list) => {
      if (active) setRows(list);
    });
    return () => {
      active = false;
    };
  }, [bookId, account.id, balance]);

  const lines = rows ? buildStatement(rows, account.id, account.currency, balance) : [];
  const isCard = account.type === 'card';
  const owed = isCard ? Math.max(0, -balance) : 0;

  const reconcile = async () => {
    if (!bookId) return;
    setBusy(true);
    setError('');
    try {
      const target = parseMinor(actual, account.currency);
      const diff = await reconcileAccount(bookId, account.id, isCard ? -Math.abs(target) : target);
      await refresh();
      setActual('');
      onToast(diff === 0 ? t('accounts.alreadyMatches') : t('accounts.reconciled', { amount: money(Math.abs(diff)) }));
    } catch {
      setError(t('money.invalidAmount'));
    } finally {
      setBusy(false);
    }
  };

  const label = (row: TransactionRow) =>
    isDebtActivity(row)
      ? `${t(`debtFlow.events.${row.type}`)}${row.person_name ? ` · ${row.person_name}` : ''}`
      : row.category_key === 'balance_adjustment'
        ? t('categories.balance_adjustment')
        : row.type === 'transfer'
          ? t('money.transfer')
          : (row.category_name ?? (row.category_key ? t(`categories.${row.category_key}`) : t(`money.${row.type}`)));

  return createPortal(
    <div className="sheet-backdrop" role="presentation" onClick={onClose}>
      <div className="sheet-container statement-sheet" role="dialog" aria-modal="true" aria-labelledby="statement-title" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="statement-head">
          <div>
            <h2 id="statement-title">{account.name === 'cash' ? t('money.cashInHand') : account.name}</h2>
            <p className="statement-balance">{money(balance)}</p>
          </div>
          <button type="button" className="icon-button" aria-label={t('common.close')} onClick={onClose}>
            <span className="material-symbols-rounded">close</span>
          </button>
        </div>
        {isCard && account.credit_limit ? (
          <div className="card-usage">
            <div className="card-usage-bar">
              <span style={{ width: `${Math.min(100, (owed / account.credit_limit) * 100)}%` }} />
            </div>
            <div className="card-usage-text">
              <span>{t('accounts.used', { amount: money(owed) })}</span>
              <span>{t('accounts.available', { amount: money(Math.max(0, account.credit_limit - owed)) })}</span>
            </div>
            {(account.statement_day || account.due_day) && (
              <small>
                {t('accounts.cardDays', { statement: account.statement_day ?? '—', due: account.due_day ?? '—' })}
              </small>
            )}
          </div>
        ) : null}
        <div className="reconcile">
          <label htmlFor="reconcile-input">{t(isCard ? 'accounts.actualOwed' : 'accounts.actualBalance')}</label>
          <div className="reconcile-row">
            <input id="reconcile-input" inputMode="decimal" placeholder={money(isCard ? owed : balance)} value={actual} onChange={(e) => setActual(e.target.value)} />
            <button type="button" className="secondary-button" disabled={busy || !actual.trim()} onClick={() => void reconcile()}>
              {t('accounts.reconcile')}
            </button>
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
        </div>
        <div className="statement-list">
          {rows === null ? null : lines.length === 0 ? (
            <p className="empty-line">{t('accounts.noActivity')}</p>
          ) : (
            lines.map(({ row, delta, balanceAfter }) => (
              <div className="statement-line" key={`${row.id}-${row.debt_id ?? ''}`}>
                <span className="statement-line-main">
                  <strong>{label(row)}</strong>
                  <small>
                    {formatDate(row.occurred_at)}
                    {row.note ? ` · ${row.note}` : ''}
                  </small>
                </span>
                <span className="statement-line-amounts">
                  <b className={delta > 0 ? 'income-text' : delta < 0 ? 'expense-text' : ''}>
                    {delta > 0 ? '+' : delta < 0 ? '−' : ''}
                    {money(Math.abs(delta))}
                  </b>
                  <small>{money(balanceAfter)}</small>
                </span>
              </div>
            ))
          )}
          {rows && rows.length >= 200 && <p className="empty-line">{t('accounts.statementLimit')}</p>}
        </div>
      </div>
    </div>,
    document.body,
  );
}

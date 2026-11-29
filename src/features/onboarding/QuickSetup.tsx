import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useMoney } from '../money/store';
import { parseMinor } from '../../lib/money';

import { SETUP_DONE_KEY } from './quickSetupState';

type WalletChoice = { key: string; label: string; type: 'mobile_wallet' | 'bank'; color: string; icon: string };

// Colored icon and name only; no provider logos.
const WALLETS: WalletChoice[] = [
  { key: 'bkash', label: 'bKash', type: 'mobile_wallet', color: '#E2136E', icon: 'smartphone' },
  { key: 'nagad', label: 'Nagad', type: 'mobile_wallet', color: '#F6921E', icon: 'smartphone' },
  { key: 'rocket', label: 'Rocket', type: 'mobile_wallet', color: '#8C3494', icon: 'smartphone' },
  { key: 'upay', label: 'Upay', type: 'mobile_wallet', color: '#0EA5E9', icon: 'smartphone' },
  { key: 'bank', label: 'Bank', type: 'bank', color: '#6366F1', icon: 'account_balance' },
];

type DebtRow = { name: string; amount: string; direction: 'receivable' | 'payable' };

export function QuickSetup({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation();
  const accounts = useMoney((s) => s.accounts);
  const books = useMoney((s) => s.books);
  const bookId = useMoney((s) => s.bookId);
  const saveAccount = useMoney((s) => s.saveAccount);
  const savePerson = useMoney((s) => s.savePerson);
  const createDebt = useMoney((s) => s.createDebt);
  const currency = books.find((b) => b.id === bookId)?.currency ?? 'BDT';

  const [cash, setCash] = useState('');
  const [wallets, setWallets] = useState<Record<string, string>>({});
  const [debts, setDebts] = useState<DebtRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const finish = () => {
    try {
      localStorage.setItem(SETUP_DONE_KEY, '1');
    } catch {
      // Storage can be unavailable; the setup simply shows again.
    }
    onDone();
  };

  const amount = (value: string) => (value.trim() ? parseMinor(value, currency) : 0);

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      const cashAccount = accounts.find((a) => a.type === 'cash' && !a.is_archived);
      const cashAmount = amount(cash);
      if (cashAccount && cashAmount) {
        await saveAccount(
          {
            name: cashAccount.name,
            type: cashAccount.type,
            provider: cashAccount.provider,
            currency: cashAccount.currency,
            openingBalance: cashAmount,
            color: cashAccount.color,
            icon: cashAccount.icon,
            includeInTotal: Boolean(cashAccount.include_in_total),
          },
          cashAccount.id,
        );
      }
      for (const wallet of WALLETS) {
        if (!(wallet.key in wallets)) continue;
        await saveAccount({
          name: wallet.label,
          type: wallet.type,
          provider: wallet.key,
          currency,
          openingBalance: amount(wallets[wallet.key]),
          color: wallet.color,
          icon: wallet.icon,
          includeInTotal: true,
        });
      }
      for (const row of debts) {
        const value = amount(row.amount);
        if (!row.name.trim() || value <= 0) continue;
        const personId = await savePerson({ name: row.name.trim() });
        await createDebt({ personId, direction: row.direction, amount: value, date: Date.now(), accountId: null });
      }
      finish();
    } catch {
      setError(t('setup.invalidAmount'));
    } finally {
      setBusy(false);
    }
  };

  const toggleWallet = (key: string) =>
    setWallets((prev) => {
      const next = { ...prev };
      if (key in next) delete next[key];
      else next[key] = '';
      return next;
    });

  return createPortal(
    <div className="setup-screen" role="dialog" aria-modal="true" aria-labelledby="setup-title">
      <div className="setup-body">
        <h1 id="setup-title">{t('setup.title')}</h1>
        <p className="setup-lead">{t('setup.lead')}</p>

        <section className="setup-section">
          <label className="setup-label" htmlFor="setup-cash">{t('money.cashInHand')}</label>
          <div className="setup-amount">
            <span>৳</span>
            <input id="setup-cash" inputMode="decimal" placeholder="0" value={cash} onChange={(e) => setCash(e.target.value)} />
          </div>
        </section>

        <section className="setup-section">
          <span className="setup-label">{t('setup.walletsTitle')}</span>
          <div className="setup-chips">
            {WALLETS.map((wallet) => (
              <button
                key={wallet.key}
                type="button"
                className={`setup-chip ${wallet.key in wallets ? 'selected' : ''}`}
                aria-pressed={wallet.key in wallets}
                onClick={() => toggleWallet(wallet.key)}
              >
                <span className="setup-chip-dot" style={{ background: wallet.color }} />
                {wallet.key === 'bank' ? t('setup.bank') : wallet.label}
              </button>
            ))}
          </div>
          {WALLETS.filter((w) => w.key in wallets).map((wallet) => (
            <div className="setup-row" key={wallet.key}>
              <span className="setup-row-name">
                <span className="setup-chip-dot" style={{ background: wallet.color }} />
                {wallet.key === 'bank' ? t('setup.bank') : wallet.label}
              </span>
              <div className="setup-amount small">
                <span>৳</span>
                <input
                  inputMode="decimal"
                  placeholder="0"
                  aria-label={t('setup.balanceOf', { name: wallet.label })}
                  value={wallets[wallet.key]}
                  onChange={(e) => setWallets((prev) => ({ ...prev, [wallet.key]: e.target.value }))}
                />
              </div>
            </div>
          ))}
        </section>

        <section className="setup-section">
          <span className="setup-label">{t('setup.debtsTitle')}</span>
          <p className="setup-hint">{t('setup.debtsHint')}</p>
          {debts.map((row, index) => (
            <div className="setup-debt" key={index}>
              <input
                className="setup-input"
                placeholder={t('setup.personName')}
                value={row.name}
                onChange={(e) => setDebts((prev) => prev.map((r, i) => (i === index ? { ...r, name: e.target.value } : r)))}
              />
              <div className="setup-debt-line">
                <div className="setup-toggle" role="group">
                  {(['receivable', 'payable'] as const).map((direction) => (
                    <button
                      key={direction}
                      type="button"
                      className={row.direction === direction ? 'selected' : ''}
                      aria-pressed={row.direction === direction}
                      onClick={() => setDebts((prev) => prev.map((r, i) => (i === index ? { ...r, direction } : r)))}
                    >
                      {t(`home.${direction}`)}
                    </button>
                  ))}
                </div>
                <div className="setup-amount small">
                  <span>৳</span>
                  <input
                    inputMode="decimal"
                    placeholder="0"
                    aria-label={t('money.amount')}
                    value={row.amount}
                    onChange={(e) => setDebts((prev) => prev.map((r, i) => (i === index ? { ...r, amount: e.target.value } : r)))}
                  />
                </div>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={t('common.delete')}
                  onClick={() => setDebts((prev) => prev.filter((_, i) => i !== index))}
                >
                  <span className="material-symbols-rounded">close</span>
                </button>
              </div>
            </div>
          ))}
          <button
            type="button"
            className="text-button"
            onClick={() => setDebts((prev) => [...prev, { name: '', amount: '', direction: 'receivable' }])}
          >
            <span className="material-symbols-rounded icon-pad">add</span>
            {t('setup.addDebt')}
          </button>
        </section>
        {error && <p className="form-error" role="alert">{error}</p>}
      </div>
      <div className="setup-actions">
        <button type="button" className="primary-button" disabled={busy || !bookId} onClick={() => void save()}>
          {t('setup.start')}
        </button>
        <button type="button" className="text-button" disabled={busy} onClick={finish}>
          {t('setup.skip')}
        </button>
      </div>
    </div>,
    document.body,
  );
}

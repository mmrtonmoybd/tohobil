import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getBookTotals, getCategoryTrends, getNetWorthHistory, listTransactions } from '../../db/repository';
import type { BookTotal, CategoryTrend, NetWorthHistoryPoint, ReportData, TransactionRow } from '../../db/types';
import { formatMinor } from '../../lib/money';
import { formatDate } from '../../lib/dates';
import { useMoney } from '../money/store';

const W = 320;
const H = 120;

/** A single line with its zero line; one accent, muted grid. */
function LineChart({ values, color, label }: { values: number[]; color: string; label: string }) {
  if (values.length < 2) return null;
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const span = max - min || 1;
  const x = (i: number) => (i / (values.length - 1)) * W;
  const y = (v: number) => H - ((v - min) / span) * H;
  const path = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  return (
    <svg className="line-chart" viewBox={`0 -4 ${W} ${H + 8}`} role="img" aria-label={label} preserveAspectRatio="none">
      <line x1="0" x2={W} y1={y(0)} y2={y(0)} className="chart-zero" />
      <path d={`${path} L${W},${y(0)} L0,${y(0)} Z`} fill={color} opacity="0.12" />
      <path d={path} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function BarList({ items, currency }: { items: { key: string; label: string; amount: number; sub?: string }[]; currency: string }) {
  const { i18n } = useTranslation();
  const max = Math.max(1, ...items.map((x) => Math.abs(x.amount)));
  return (
    <div className="bar-list">
      {items.map((item) => (
        <div className="bar-list-row" key={item.key}>
          <div className="bar-list-text">
            <span>{item.label}</span>
            <b>{formatMinor(item.amount, currency, i18n.language)}</b>
          </div>
          {item.sub && <small>{item.sub}</small>}
          <div className="bar-track">
            <span style={{ width: `${(Math.abs(item.amount) / max) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ReportsExtras({
  report,
  from,
  to,
  currency,
  selectedCategoryId,
}: {
  report: ReportData;
  from: number;
  to: number;
  currency: string;
  selectedCategoryId: string | null;
}) {
  const { t, i18n } = useTranslation();
  const bookId = useMoney((s) => s.bookId);
  const receivable = useMoney((s) => s.receivable);
  const payable = useMoney((s) => s.payable);
  const overdueAmount = useMoney((s) => s.overdue);
  const debts = useMoney((s) => s.debts);
  const people = useMoney((s) => s.people);
  const [trends, setTrends] = useState<CategoryTrend[]>([]);
  const [books, setBooks] = useState<BookTotal[]>([]);
  const [netWorth, setNetWorth] = useState<NetWorthHistoryPoint[]>([]);
  const [drill, setDrill] = useState<TransactionRow[]>([]);
  const money = (value: number, cur = currency) => formatMinor(value, cur, i18n.language);
  const name = (n: string | null, key: string | null) => n || (key ? t(`categories.${key}`) : t('money.uncategorized'));

  useEffect(() => {
    if (!bookId) return;
    let active = true;
    const days = Math.max(7, Math.min(365, Math.round((Math.min(to, Date.now()) - from) / 86_400_000)));
    void Promise.all([getCategoryTrends(bookId, from), getBookTotals(from, to), getNetWorthHistory(bookId, days)]).then(
      ([nextTrends, nextBooks, nextWorth]) => {
        if (!active) return;
        setTrends(nextTrends);
        setBooks(nextBooks);
        setNetWorth(nextWorth);
      },
    );
    return () => {
      active = false;
    };
  }, [bookId, from, to]);

  useEffect(() => {
    if (!bookId || !selectedCategoryId) return;
    let active = true;
    void listTransactions({
      bookId,
      from,
      to,
      type: 'expense',
      categoryId: selectedCategoryId === 'uncategorized' ? undefined : selectedCategoryId,
      limit: 100,
    }).then((rows) => {
      if (active) setDrill(selectedCategoryId === 'uncategorized' ? rows.filter((r) => !r.category_id) : rows);
    });
    return () => {
      active = false;
    };
  }, [bookId, from, to, selectedCategoryId]);

  const cashFlow = useMemo(
    () =>
      report.dailyTrend.reduce<number[]>((acc, d) => {
        acc.push((acc[acc.length - 1] ?? 0) + d.income - d.expense);
        return acc;
      }, []),
    [report.dailyTrend],
  );

  const openDebts = useMemo(() => debts.filter((d) => d.outstanding > 0), [debts]);
  const topPeople = useMemo(() => {
    const totals = new Map<string, number>();
    for (const d of openDebts) {
      const signed = d.direction === 'receivable' ? d.outstanding : -d.outstanding;
      totals.set(d.person_id, (totals.get(d.person_id) ?? 0) + signed);
    }
    return [...totals.entries()]
      .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
      .slice(0, 5)
      .map(([personId, amount]) => ({ personId, amount, name: people.find((p) => p.id === personId)?.name ?? '' }));
  }, [openDebts, people]);

  const selectedCategory = report.categories.find((c) => c.categoryId === selectedCategoryId);
  const monthLabel = (ms: number) => new Date(ms).toLocaleDateString(i18n.language === 'bn' ? 'bn-BD' : 'en-GB', { month: 'short' });

  return (
    <>
      {selectedCategory && (
        <section className="surface-card report-card">
          <h3>{t('reports.inCategory', { name: selectedCategory.name })}</h3>
          {drill.map((tx) => (
            <div className="statement-line" key={tx.id}>
              <span className="statement-line-main">
                <strong>{tx.note || selectedCategory.name}</strong>
                <small>{formatDate(tx.occurred_at)} · {tx.account_name === 'cash' ? t('money.cashInHand') : tx.account_name}</small>
              </span>
              <b className="expense-text">−{money(tx.amount)}</b>
            </div>
          ))}
        </section>
      )}

      {cashFlow.length > 1 && (
        <section className="surface-card report-card">
          <h3>{t('reports.cashFlow')}</h3>
          <p className="report-figure">{money(cashFlow[cashFlow.length - 1])}</p>
          <LineChart values={cashFlow} color={cashFlow[cashFlow.length - 1] >= 0 ? '#22c55e' : '#f43f5e'} label={t('reports.cashFlow')} />
          <small className="report-note">{t('reports.cashFlowNote')}</small>
        </section>
      )}

      {trends.length > 0 && (
        <section className="surface-card report-card">
          <h3>{t('reports.categoryTrends')}</h3>
          {trends.map((trend) => {
            const max = Math.max(1, ...trend.months.map((m) => m.amount));
            return (
              <div className="trend-row" key={trend.categoryId}>
                <div className="trend-name">
                  <span className="stat-dot" style={{ background: trend.color }} />
                  {name(trend.name, trend.i18nKey)}
                </div>
                <div className="trend-bars" role="img" aria-label={trend.months.map((m) => `${monthLabel(m.from)} ${money(m.amount)}`).join(', ')}>
                  {trend.months.map((m, i) => (
                    <span key={m.from} className="trend-bar">
                      <span style={{ height: `${Math.max(4, (m.amount / max) * 100)}%`, background: i === trend.months.length - 1 ? trend.color : undefined }} />
                      <small>{monthLabel(m.from)}</small>
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </section>
      )}

      {netWorth.length > 1 && (
        <section className="surface-card report-card">
          <h3>{t('reports.netWorthOverTime')}</h3>
          <p className="report-figure">{money(netWorth[netWorth.length - 1].netWorth)}</p>
          <LineChart values={netWorth.map((p) => p.netWorth)} color="#6366f1" label={t('reports.netWorthOverTime')} />
        </section>
      )}

      {report.accounts.length > 0 && (
        <section className="surface-card report-card">
          <h3>{t('reports.byAccount')}</h3>
          <BarList
            currency={currency}
            items={report.accounts.map((a) => ({
              key: a.accountId,
              label: a.name === 'cash' ? t('money.cashInHand') : a.name,
              amount: a.expense,
              sub: t('reports.inOut', { income: money(a.income, a.currency), expense: money(a.expense, a.currency) }),
            }))}
          />
        </section>
      )}

      {report.tags.length > 0 && (
        <section className="surface-card report-card">
          <h3>{t('reports.byTag')}</h3>
          <BarList currency={currency} items={report.tags.map((tag) => ({ key: tag.tagId, label: `#${tag.name}`, amount: tag.amount }))} />
        </section>
      )}

      {books.length > 1 && (
        <section className="surface-card report-card">
          <h3>{t('reports.byBook')}</h3>
          {books.map((b) => (
            <div className="statement-line" key={b.bookId}>
              <span className="statement-line-main">
                <strong>{b.name === 'personal' ? t('money.personal') : b.name}</strong>
                <small>{t('reports.inOut', { income: money(b.income, b.currency), expense: money(b.expense, b.currency) })}</small>
              </span>
              <b className={b.income - b.expense >= 0 ? 'income-text' : 'expense-text'}>{money(b.income - b.expense, b.currency)}</b>
            </div>
          ))}
        </section>
      )}

      <section className="surface-card report-card">
        <h3>{t('reports.denaPaona')}</h3>
        <div className="debt-summary-grid">
          <div className="debt-summary-card">
            <small><span className="stat-dot" style={{ background: '#0ea5e9' }} />{t('home.receivable')}</small>
            <strong>{money(receivable)}</strong>
          </div>
          <div className="debt-summary-card">
            <small><span className="stat-dot" style={{ background: '#f59e0b' }} />{t('home.payable')}</small>
            <strong>{money(payable)}</strong>
          </div>
          <div className="debt-summary-card">
            <small><span className="stat-dot" style={{ background: '#f43f5e' }} />{t('debtFlow.overdue')}</small>
            <strong>{money(overdueAmount)}</strong>
          </div>
        </div>
        {topPeople.map((p) => (
          <div className="statement-line" key={p.personId}>
            <span className="statement-line-main">
              <strong>{p.name}</strong>
              <small>{t(p.amount >= 0 ? 'reports.owesYou' : 'reports.youOwe')}</small>
            </span>
            <b className={p.amount >= 0 ? 'paona-text' : 'dena-text'}>{money(Math.abs(p.amount))}</b>
          </div>
        ))}
      </section>
    </>
  );
}

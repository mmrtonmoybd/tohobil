import { useBackHandler } from '../../lib/backStack';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { api, ApiError, getApiBaseUrl, token } from '../../app/identity';
import { compressImage } from '../../lib/fileStorage';
import { formatDateTime } from '../../lib/dates';

type FaqItem = { id: number; category: string; title: string; content: string };

/** FAQ from the server, plus the battery-saver article that ships with the app. */
export function HelpScreen({ onFeedback }: { onFeedback: () => void }) {
  const { t, i18n } = useTranslation();
  const [items, setItems] = useState<FaqItem[] | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    api<{ data: FaqItem[] }>(`content/faq?lang=${i18n.language === 'bn' ? 'bn' : 'en'}`)
      .then((res) => setItems(res.data ?? []))
      .catch(() => setItems([]));
  }, [i18n.language]);

  const builtIn: FaqItem = {
    id: -1,
    category: 'notifications',
    title: t('notifications.batteryGuideTitle'),
    content: t('notifications.batteryGuideDesc'),
  };
  const all = [...(items ?? []), builtIn];
  const needle = query.trim().toLowerCase();
  const shown = needle ? all.filter((x) => `${x.title} ${x.content}`.toLowerCase().includes(needle)) : all;

  return (
    <div className="support-screen">
      <input
        className="search-box"
        type="search"
        placeholder={t('help.search')}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="surface-card faq-list">
        {shown.map((item) => (
          <div className="faq-item" key={item.id}>
            <button
              type="button"
              className="faq-question"
              aria-expanded={open === item.id}
              onClick={() => setOpen(open === item.id ? null : item.id)}
            >
              <span>{item.title}</span>
              <span className="material-symbols-rounded">{open === item.id ? 'expand_less' : 'expand_more'}</span>
            </button>
            {open === item.id && <p className="faq-answer">{item.content}</p>}
          </div>
        ))}
        {items !== null && shown.length === 0 && <p className="empty-line">{t('help.noResults')}</p>}
      </div>
      <div className="surface-card support-cta">
        <p>{t('help.stillStuck')}</p>
        <button type="button" className="primary-button" onClick={onFeedback}>
          {t('help.contact')}
        </button>
      </div>
    </div>
  );
}

/** Sends feedback as a support ticket, with an optional screenshot. */
export function FeedbackScreen({ onToast, onSent }: { onToast: (message: string) => void; onSent: () => void }) {
  const { t } = useTranslation();
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [shot, setShot] = useState<{ blob: Blob; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => () => {
    if (shot) URL.revokeObjectURL(shot.url);
  }, [shot]);

  const pickScreenshot = async () => {
    try {
      const photo = await Camera.getPhoto({ source: CameraSource.Photos, resultType: CameraResultType.Uri, quality: 85 });
      if (!photo.webPath) return;
      const raw = await (await fetch(photo.webPath)).blob();
      const { blob } = await compressImage(raw, 1600, 0.8);
      setShot({ blob, url: URL.createObjectURL(blob) });
    } catch {
      // Picker closed.
    }
  };

  const send = async () => {
    if (message.trim().length < 3) {
      setError(t('feedback.tooShort'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      const form = new FormData();
      form.append('subject', subject.trim() || t('feedback.defaultSubject'));
      form.append('message', message.trim());
      if (shot) form.append('screenshot', shot.blob, 'screenshot.jpg');
      const authToken = await token();
      const res = await fetch(`${getApiBaseUrl()}/api/v1/feedback`, {
        method: 'POST',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
        body: form,
      });
      if (!res.ok) throw new ApiError('HTTP_ERROR', t('feedback.failed'), res.status);
      onToast(t('feedback.sent'));
      onSent();
    } catch {
      setError(t('feedback.failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="support-screen">
      <p className="section-note">{t('feedback.lead')}</p>
      <label className="field-block">
        <span>{t('feedback.subject')}</span>
        <input value={subject} maxLength={150} onChange={(e) => setSubject(e.target.value)} placeholder={t('feedback.defaultSubject')} />
      </label>
      <label className="field-block">
        <span>{t('feedback.message')}</span>
        <textarea rows={6} value={message} onChange={(e) => setMessage(e.target.value)} />
      </label>
      {shot ? (
        <div className="feedback-shot">
          <img src={shot.url} alt={t('feedback.screenshot')} />
          <button type="button" className="text-button" onClick={() => setShot(null)}>
            {t('feedback.removeScreenshot')}
          </button>
        </div>
      ) : (
        <button type="button" className="secondary-button" onClick={() => void pickScreenshot()}>
          <span className="material-symbols-rounded icon-pad">add_photo_alternate</span>
          {t('feedback.addScreenshot')}
        </button>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
      <button type="button" className="primary-button" disabled={busy} onClick={() => void send()}>
        {t('feedback.send')}
      </button>
    </div>
  );
}

type Ticket = { id: number; subject: string | null; message: string; status: string; created_at: string };
type Reply = { id: number; sender_type: 'user' | 'admin'; message: string; created_at: string };

/** The person's own support conversations, with replies from the team. */
export function SupportTicketsScreen({ onNew }: { onNew: () => void }) {
  const { t } = useTranslation();
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const [thread, setThread] = useState<{ ticket: Ticket; replies: Reply[] } | null>(null);
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useBackHandler(openId !== null, () => {
    setOpenId(null);
    setThread(null);
  });
  const loadList = () =>
    api<{ data: Ticket[] }>('support/tickets')
      .then((res) => setTickets(res.data ?? []))
      .catch(() => setTickets([]));

  useEffect(() => {
    void loadList();
  }, []);

  useEffect(() => {
    if (openId === null) return;
    api<{ ticket: Ticket; replies: Reply[] }>(`support/tickets/${openId}`)
      .then(setThread)
      .catch(() => setError(t('support.loadFailed')));
  }, [openId, t]);

  const sendReply = async () => {
    if (!thread || !reply.trim()) return;
    setBusy(true);
    try {
      await api(`support/tickets/${thread.ticket.id}/reply`, { method: 'POST', body: JSON.stringify({ message: reply.trim() }) });
      setReply('');
      setThread(await api<{ ticket: Ticket; replies: Reply[] }>(`support/tickets/${thread.ticket.id}`));
    } catch {
      setError(t('support.replyFailed'));
    } finally {
      setBusy(false);
    }
  };

  if (openId !== null && thread) {
    return (
      <div className="support-screen">
        <button type="button" className="text-button" onClick={() => { setOpenId(null); setThread(null); void loadList(); }}>
          <span className="material-symbols-rounded icon-pad">arrow_back</span>
          {t('support.allTickets')}
        </button>
        <h2 className="section-title">{thread.ticket.subject || t('feedback.defaultSubject')}</h2>
        <div className="chat">
          <div className="chat-bubble mine">
            <p>{thread.ticket.message}</p>
            <small>{formatDateTime(thread.ticket.created_at)}</small>
          </div>
          {thread.replies.map((r) => (
            <div key={r.id} className={`chat-bubble ${r.sender_type === 'user' ? 'mine' : 'theirs'}`}>
              {r.sender_type === 'admin' && <strong>{t('support.team')}</strong>}
              <p>{r.message}</p>
              <small>{formatDateTime(r.created_at)}</small>
            </div>
          ))}
        </div>
        {thread.ticket.status !== 'resolved' && (
          <div className="chat-compose">
            <textarea rows={2} value={reply} placeholder={t('support.replyPlaceholder')} onChange={(e) => setReply(e.target.value)} />
            <button type="button" className="primary-button" disabled={busy || !reply.trim()} onClick={() => void sendReply()}>
              {t('support.send')}
            </button>
          </div>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
      </div>
    );
  }

  return (
    <div className="support-screen">
      {tickets !== null && tickets.length === 0 ? (
        <div className="surface-card empty-state">
          <p>{t('support.empty')}</p>
          <button type="button" className="primary-button" onClick={onNew}>
            {t('help.contact')}
          </button>
        </div>
      ) : (
        <>
          <div className="surface-card debt-list">
            {(tickets ?? []).map((ticket) => (
              <button key={ticket.id} type="button" className="debt-person-row" onClick={() => setOpenId(ticket.id)}>
                <span className="tile-icon" style={{ background: '#0ea5e920', color: '#0ea5e9' }}>
                  <span className="material-symbols-rounded">support_agent</span>
                </span>
                <span>
                  <strong>{ticket.subject || t('feedback.defaultSubject')}</strong>
                  <small>{formatDateTime(ticket.created_at)}</small>
                </span>
                <b className={`ticket-status ${ticket.status}`}>{t(`support.status_${ticket.status}`, { defaultValue: ticket.status })}</b>
              </button>
            ))}
          </div>
          <button type="button" className="secondary-button" onClick={onNew}>
            {t('help.contact')}
          </button>
        </>
      )}
    </div>
  );
}

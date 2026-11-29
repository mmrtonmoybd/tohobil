import { useEffect, useState } from 'react';
import { Badge, Button, Group, Select, Stack, Switch, TextInput } from '@mantine/core';
import { adminFetch } from '../lib/api';
import { t } from '../lib/copy';

interface SmsData {
  enabled: boolean;
  active: boolean;
  driver: string;
  drivers: Array<{ value: string; label: string; available: boolean }>;
  environment: string;
  sender: string;
  sent_today: number;
  log: Array<{ id: number; phone: string; purpose: string; masked_body: string; status: string; created_at: string }>;
}

export function SmsPage() {
  const [data, setData] = useState<SmsData | null>(null);
  const [phone, setPhone] = useState('+8801');
  const [sender, setSender] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);

  function load() {
    adminFetch<SmsData>('sms')
      .then((next) => {
        setData(next);
        setSender(next.sender);
      })
      .catch((error: Error) => setNotice(error.message));
  }
  useEffect(() => { load(); }, []);

  function save(changes: Partial<{ enabled: boolean; driver: string; sender: string }>) {
    setSaving(true);
    adminFetch<{ active: boolean }>('sms/settings', { method: 'POST', body: JSON.stringify(changes) })
      .then(() => load())
      .catch((error: Error) => setNotice(error.message))
      .finally(() => setSaving(false));
  }

  const driverUnavailable = data ? !data.drivers.find((d) => d.value === data.driver)?.available : false;

  return (
    <Stack>
      <h1 style={{ fontSize: 22, margin: 0 }}>{t('smsTitle')}</h1>
      <div className="surface-card" style={{ padding: 16 }}>
        <Group justify="space-between" align="flex-start">
          <div>
            <strong>Text-message system</strong>
            <div style={{ color: 'var(--admin-muted, #64748b)', fontSize: 13, maxWidth: 520 }}>
              When off, the app hides password reset by code, phone verification and phone change. People sign in and delete accounts with their password.
            </div>
          </div>
          <Group gap="xs">
            <Badge color={data?.active ? 'teal' : 'gray'}>{data?.active ? 'Sending' : 'Off'}</Badge>
            <Switch
              aria-label="Text-message system"
              checked={data?.enabled ?? false}
              disabled={!data || saving}
              onChange={(event) => save({ enabled: event.currentTarget.checked })}
            />
          </Group>
        </Group>
        {data?.enabled && driverUnavailable && (
          <div style={{ marginTop: 12, color: '#b45309', fontSize: 13 }}>
            The selected driver cannot run in the {data.environment} environment, so no codes are sent. Connect a real SMS gateway first.
          </div>
        )}
        <Group mt="md" align="flex-end">
          <Select
            label="Driver"
            value={data?.driver ?? 'log'}
            data={(data?.drivers ?? []).map((d) => ({ value: d.value, label: d.available ? d.label : `${d.label} (not here)` }))}
            onChange={(value) => value && save({ driver: value })}
            disabled={saving}
          />
          <TextInput label="Sender name" maxLength={11} value={sender} onChange={(event) => setSender(event.currentTarget.value)} />
          <Button variant="default" disabled={saving || sender === data?.sender} onClick={() => save({ sender })}>Save sender</Button>
        </Group>
        <div style={{ marginTop: 12, fontSize: 13 }}>Sent today: {data?.sent_today ?? 0}</div>
      </div>
      <div className="surface-card" style={{ padding: 16 }}>
        <TextInput label="Send a test code to (E.164)" value={phone} onChange={(event) => setPhone(event.currentTarget.value)} />
        <Button mt="sm" disabled={!data?.active} onClick={() => adminFetch<{ message: string }>('sms/test', { method: 'POST', body: JSON.stringify({ phone }) }).then((res) => { setNotice(res.message); load(); }).catch((error: Error) => setNotice(error.message))}>Send test code</Button>
        {notice && <div style={{ marginTop: 8 }}>{notice}</div>}
      </div>
      <div className="surface-card">
        <table className="admin-table">
          <thead><tr><th>When</th><th>Phone</th><th>Purpose</th><th>Body</th><th>Status</th></tr></thead>
          <tbody>
            {(data?.log ?? []).map((row) => (
              <tr key={row.id}><td>{row.created_at}</td><td>{row.phone}</td><td>{row.purpose}</td><td>{row.masked_body}</td><td>{row.status}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </Stack>
  );
}

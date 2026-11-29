import { useMemo, useState } from 'react';
import { ServerTable, type ServerColumn } from '../components/ServerTable';
import { adminFetch } from '../lib/api';
import { t } from '../lib/copy';
import { Search, ShieldAlert, UserX, UserCheck, RefreshCw, Smartphone } from 'lucide-react';

interface UserItem {
  id: number;
  name: string;
  phone: string;
  email: string | null;
  platform: string;
  app_version?: string | null;
  language?: string | null;
  country?: string | null;
  status: 'active' | 'disabled' | 'blocked';
  created_at: string;
  last_seen_at: string | null;
}

interface UserDetail {
  user: UserItem;
  devices: Array<{ id: number; model: string; platform: string; os_version: string; last_seen_at: string }>;
  sessions_count: number;
  record_counts: {
    transactions: number;
    debts: number;
    files: number;
    storage_used: number;
  };
}

export function UsersPage() {
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [status, setStatus] = useState('');
  const [platform, setPlatform] = useState('');
  const [language, setLanguage] = useState('');
  const [hasPush, setHasPush] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [activeUser, setActiveUser] = useState<UserDetail | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const loadUsers = () => setReloadKey((k) => k + 1);
  const params = useMemo(
    () => ({ search: appliedSearch, status, platform, language, ...(hasPush ? { has_push: '1' } : {}) }),
    [appliedSearch, status, platform, language, hasPush],
  );
  const columns = useMemo<ServerColumn<UserItem>[]>(
    () => [
      { id: 'id', header: 'ID', sortKey: 'id', cell: (u) => `#${u.id}` },
      { id: 'name', header: 'Name', sortKey: 'name', cell: (u) => <strong>{u.name}</strong> },
      { id: 'phone', header: 'Phone', sortKey: 'phone', cell: (u) => u.phone },
      { id: 'email', header: 'Email', cell: (u) => u.email ?? '—', hiddenByDefault: true },
      { id: 'platform', header: 'Platform', sortKey: 'platform', cell: (u) => u.platform || '—' },
      { id: 'app_version', header: 'App version', sortKey: 'app_version', cell: (u) => u.app_version || '—', hiddenByDefault: true },
      { id: 'language', header: 'Language', sortKey: 'language', cell: (u) => u.language || '—', hiddenByDefault: true },
      { id: 'country', header: 'Country', sortKey: 'country', cell: (u) => u.country || '—', hiddenByDefault: true },
      {
        id: 'status',
        header: 'Status',
        sortKey: 'status',
        cell: (u) => (
          <span className={`badge ${u.status === 'active' ? 'badge-success' : u.status === 'disabled' ? 'badge-warning' : 'badge-danger'}`}>{u.status}</span>
        ),
      },
      { id: 'last_seen_at', header: 'Last active', sortKey: 'last_seen_at', cell: (u) => (u.last_seen_at ? new Date(u.last_seen_at.replace(' ', 'T')).toLocaleDateString() : 'Never') },
      { id: 'created_at', header: 'Joined', sortKey: 'created_at', cell: (u) => new Date(u.created_at.replace(' ', 'T')).toLocaleDateString() },
      {
        id: 'actions',
        header: 'Actions',
        align: 'right',
        cell: (u) => (
          <button className="btn-secondary" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => void viewDetail(u.id)}>
            Inspect
          </button>
        ),
      },
    ],
    // viewDetail only reads state setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setAppliedSearch(search.trim());
  }

  async function viewDetail(id: number) {
    try {
      const detail = await adminFetch<UserDetail>(`users/${id}`);
      setActiveUser(detail);
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to load details');
    }
  }

  async function handleDisable(id: number) {
    const reason = prompt('Enter reason for disabling this user account:');
    if (!reason) return;
    setActionLoading(true);
    try {
      await adminFetch(`users/${id}/disable`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      loadUsers();
      if (activeUser?.user.id === id) viewDetail(id);
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Error');
    } finally {
      setActionLoading(false);
    }
  }

  async function handleEnable(id: number) {
    if (!confirm('Re-enable this user account?')) return;
    setActionLoading(true);
    try {
      await adminFetch(`users/${id}/enable`, { method: 'POST' });
      loadUsers();
      if (activeUser?.user.id === id) viewDetail(id);
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Error');
    } finally {
      setActionLoading(false);
    }
  }

  async function handleBlock(id: number) {
    const reason = prompt('CONFIRM PERMANENT BLOCK: Enter reason for blocking user and phone number:');
    if (!reason) return;
    setActionLoading(true);
    try {
      await adminFetch(`users/${id}/block`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      loadUsers();
      if (activeUser?.user.id === id) viewDetail(id);
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Error');
    } finally {
      setActionLoading(false);
    }
  }

  async function postAction(path: string, body?: unknown) {
    setActionLoading(true);
    try {
      await adminFetch(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined });
      if (activeUser) viewDetail(activeUser.user.id);
      loadUsers();
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Error');
    } finally {
      setActionLoading(false);
    }
  }

  async function handleRevoke(id: number) {
    if (!confirm('Sign out user from all active devices immediately?')) return;
    try {
      await adminFetch(`users/${id}/revoke-sessions`, { method: 'POST' });
      alert('All user device sessions revoked.');
      if (activeUser?.user.id === id) viewDetail(id);
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Error');
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700, margin: '0 0 4px' }}>Users Directory</h1>
          <p style={{ color: 'var(--admin-muted)', fontSize: 13, margin: 0 }}>
            Search, inspect registered accounts, view device telemetry and access control.
          </p>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="surface-card" style={{ padding: 16 }}>
        <form onSubmit={handleSearch} style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 240, position: 'relative' }}>
            <Search size={18} color="var(--admin-muted)" style={{ position: 'absolute', left: 12, top: 11 }} />
            <input
              type="text"
              placeholder="Search by name, phone, email, or user ID..."
              className="input-field"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ paddingLeft: 38 }}
            />
          </div>

          <select
            className="input-field"
            style={{ width: 160 }}
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="disabled">Disabled</option>
            <option value="blocked">Blocked</option>
          </select>
          <select className="input-field" style={{ width: 140 }} value={platform} onChange={(e) => setPlatform(e.target.value)}>
            <option value="">All platforms</option>
            <option value="android">Android</option>
            <option value="ios">iOS</option>
          </select>
          <select className="input-field" style={{ width: 140 }} value={language} onChange={(e) => setLanguage(e.target.value)}>
            <option value="">All languages</option>
            <option value="bn">Bangla</option>
            <option value="en">English</option>
          </select>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
            <input type="checkbox" checked={hasPush} onChange={(e) => setHasPush(e.target.checked)} />
            Has push
          </label>

          <button type="submit" className="btn-primary">
            Filter
          </button>
        </form>
      </div>

      {/* Table */}
      <div className="surface-card">
        <ServerTable endpoint="users" params={params} columns={columns} storageKey="users" exportName="users" reloadKey={reloadKey} emptyText="No users match your search." />
      </div>

      {/* User Detail Modal */}
      {activeUser && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9990,
            background: 'rgba(0, 0, 0, 0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
          }}
          onClick={() => setActiveUser(null)}
        >
          <div
            className="surface-card"
            style={{ width: '100%', maxWidth: 640, maxHeight: '90vh', overflowY: 'auto', padding: 28 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
              <div>
                <h2 style={{ fontSize: 20, fontWeight: 700, margin: '0 0 4px' }}>{activeUser.user.name}</h2>
                <span style={{ color: 'var(--admin-muted)', fontSize: 13 }}>User #{activeUser.user.id} • {activeUser.user.phone}</span>
              </div>
              <span className={`badge ${activeUser.user.status === 'active' ? 'badge-success' : activeUser.user.status === 'disabled' ? 'badge-warning' : 'badge-danger'}`}>
                {activeUser.user.status}
              </span>
            </div>

            {/* Privacy Card */}
            <div style={{ padding: 14, borderRadius: 10, background: 'var(--admin-bg)', border: '1px solid var(--admin-border)', marginBottom: 20 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--admin-primary)', marginBottom: 6 }}>
                STRICT PRIVACY POLICY:
              </div>
              <div style={{ fontSize: 12, color: 'var(--admin-muted)', lineHeight: 1.4 }}>
                Admins can only see record counts and file storage sizes. Transaction figures, amounts, account numbers, and personal ledger notes are never exposed.
              </div>
            </div>

            {/* Counts Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, marginBottom: 20 }}>
              <div style={{ padding: 12, background: 'var(--admin-bg)', borderRadius: 8, textAlign: 'center' }}>
                <div style={{ fontSize: 18, fontWeight: 700 }}>{activeUser.record_counts.transactions}</div>
                <div style={{ fontSize: 11, color: 'var(--admin-muted)' }}>Transactions</div>
              </div>
              <div style={{ padding: 12, background: 'var(--admin-bg)', borderRadius: 8, textAlign: 'center' }}>
                <div style={{ fontSize: 18, fontWeight: 700 }}>{activeUser.record_counts.debts}</div>
                <div style={{ fontSize: 11, color: 'var(--admin-muted)' }}>Debts Tracked</div>
              </div>
              <div style={{ padding: 12, background: 'var(--admin-bg)', borderRadius: 8, textAlign: 'center' }}>
                <div style={{ fontSize: 18, fontWeight: 700 }}>{activeUser.record_counts.files}</div>
                <div style={{ fontSize: 11, color: 'var(--admin-muted)' }}>Files Uploaded</div>
              </div>
              <div style={{ padding: 12, background: 'var(--admin-bg)', borderRadius: 8, textAlign: 'center' }}>
                <div style={{ fontSize: 18, fontWeight: 700 }}>{(activeUser.record_counts.storage_used / 1024 / 1024).toFixed(1)} MB</div>
                <div style={{ fontSize: 11, color: 'var(--admin-muted)' }}>Cloud Storage</div>
              </div>
            </div>

            {/* Devices List */}
            <div style={{ marginBottom: 24 }}>
              <h4 style={{ fontSize: 14, fontWeight: 600, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Smartphone size={16} /> Registered Devices ({activeUser.devices.length})
              </h4>
              {activeUser.devices.length === 0 ? (
                <div style={{ fontSize: 13, color: 'var(--admin-muted)' }}>No device registered</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {activeUser.devices.map((d) => (
                    <div key={d.id} style={{ padding: '8px 12px', background: 'var(--admin-bg)', borderRadius: 8, fontSize: 13, display: 'flex', justifyContent: 'space-between' }}>
                      <span>{d.model || 'Unknown Device'} ({d.platform} {d.os_version})</span>
                      <span style={{ color: 'var(--admin-muted)', fontSize: 11 }}>Active: {new Date(d.last_seen_at).toLocaleDateString()}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ display: 'grid', gap: 8, marginBottom: 16 }}>
              <button className="btn-secondary" type="button" disabled={actionLoading} onClick={() => postAction(`users/${activeUser.user.id}/verify-phone`)}>{t('verifyPhone')}</button>
              <button className="btn-secondary" type="button" disabled={actionLoading} onClick={() => {
                const name = prompt(t('saveProfile'), activeUser.user.name);
                if (!name) return;
                adminFetch(`users/${activeUser.user.id}`, { method: 'PUT', body: JSON.stringify({ name }) })
                  .then(() => viewDetail(activeUser.user.id))
                  .catch((e) => alert(e instanceof Error ? e.message : 'Error'));
              }}>{t('saveProfile')}</button>
              <button className="btn-secondary" type="button" disabled={actionLoading} onClick={() => {
                const quota = prompt(t('setQuota'), '1024');
                if (quota !== null) postAction(`users/${activeUser.user.id}/quota`, { quota_mb: Number(quota) });
              }}>{t('setQuota')}</button>
              <button className="btn-secondary" type="button" disabled={actionLoading} onClick={() => {
                const note = prompt(t('addNote'));
                if (note) postAction(`users/${activeUser.user.id}/notes`, { note });
              }}>{t('addNote')}</button>
              <button className="btn-secondary" type="button" disabled={actionLoading} onClick={() => {
                const current_password = prompt(t('reenterPassword'));
                if (current_password && confirm(t('deleteUserHelp'))) {
                  adminFetch(`users/${activeUser.user.id}`, { method: 'DELETE', body: JSON.stringify({ current_password }) })
                    .then(() => viewDetail(activeUser.user.id))
                    .catch((e) => alert(e instanceof Error ? e.message : 'Error'));
                }
              }}>{t('deleteUser')}</button>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--admin-muted)' }}>{t('deleteUserHelp')}</p>
            </div>

            {/* Administrative Actions */}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', borderTop: '1px solid var(--admin-border)', paddingTop: 20 }}>
              {activeUser.user.status === 'active' ? (
                <button className="btn-secondary" disabled={actionLoading} onClick={() => handleDisable(activeUser.user.id)}>
                  <UserX size={16} color="var(--admin-warning)" /> Suspend Account
                </button>
              ) : (
                <button className="btn-secondary" disabled={actionLoading} onClick={() => handleEnable(activeUser.user.id)}>
                  <UserCheck size={16} color="var(--admin-success)" /> Enable Account
                </button>
              )}

              {activeUser.user.status !== 'blocked' && (
                <button className="btn-secondary" disabled={actionLoading} onClick={() => handleBlock(activeUser.user.id)}>
                  <ShieldAlert size={16} color="var(--admin-danger)" /> Block & Ban Phone
                </button>
              )}

              <button className="btn-secondary" disabled={actionLoading} onClick={() => handleRevoke(activeUser.user.id)}>
                <RefreshCw size={16} /> Sign Out All Devices
              </button>

              <button className="btn-primary" style={{ marginLeft: 'auto' }} onClick={() => setActiveUser(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Badge, Button, Group, SegmentedControl, Textarea } from '@mantine/core';
import { adminFetch } from '../lib/api';

type LegalPage = { html: string; custom: boolean; url: string };
type Pages = Record<'privacy' | 'terms', LegalPage>;

/** Edit the public privacy policy and terms pages (served at /privacy and /terms). */
export function LegalEditor() {
  const [pages, setPages] = useState<Pages | null>(null);
  const [page, setPage] = useState<'privacy' | 'terms'>('privacy');
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  const load = () =>
    adminFetch<{ pages: Pages }>('content/legal')
      .then((res) => {
        setPages(res.pages);
        setDraft(res.pages[page].html);
      })
      .catch((e: Error) => setNotice(e.message));

  useEffect(() => {
    void load();
    // Reload only when switching pages.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  const save = (html: string) => {
    setSaving(true);
    adminFetch('content/legal', { method: 'POST', body: JSON.stringify({ page, html }) })
      .then(() => {
        setNotice(html ? 'Published' : 'Back to the bundled copy');
        return load();
      })
      .catch((e: Error) => setNotice(e.message))
      .finally(() => setSaving(false));
  };

  const current = pages?.[page];

  return (
    <div className="surface-card" style={{ padding: 24 }}>
      <Group justify="space-between" mb="sm">
        <div>
          <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Privacy policy and terms</h3>
          <p style={{ color: 'var(--admin-muted)', fontSize: 13, margin: '4px 0 0' }}>
            Full HTML page. The app's Settings and the store listing link here.
          </p>
        </div>
        <SegmentedControl value={page} onChange={(v) => setPage(v as 'privacy' | 'terms')} data={[{ value: 'privacy', label: 'Privacy' }, { value: 'terms', label: 'Terms' }]} />
      </Group>
      {current && (
        <Group gap="xs" mb="xs">
          <Badge color={current.custom ? 'teal' : 'gray'}>{current.custom ? 'Edited' : 'Bundled copy'}</Badge>
          <a href={current.url} target="_blank" rel="noreferrer" style={{ fontSize: 13 }}>
            {current.url}
          </a>
        </Group>
      )}
      <Textarea value={draft} onChange={(e) => setDraft(e.currentTarget.value)} autosize minRows={12} maxRows={28} styles={{ input: { fontFamily: 'monospace', fontSize: 12 } }} />
      <Group mt="sm" gap="xs">
        <Button loading={saving} disabled={!draft.trim()} onClick={() => save(draft)}>
          Publish
        </Button>
        {current?.custom && (
          <Button variant="default" disabled={saving} onClick={() => save('')}>
            Use bundled copy
          </Button>
        )}
        {notice && <span style={{ fontSize: 13 }}>{notice}</span>}
      </Group>
    </div>
  );
}

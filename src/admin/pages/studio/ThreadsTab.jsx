// Admin -> Beads & charms -> Threads: the thread choices on the studio's charm & thread step.
// Stored on the studio settings (BraceletConfig.threadTypes / defaultThreadType / packaging.thread).
import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Pencil, Star, Trash2 } from 'lucide-react';
import { mediaUrl } from '../../../api/client';
import { money } from '../../lib/format';
import { apiSend, useApiMutation } from '../../lib/query';
import { Badge, Button, DataTable, Drawer, EmptyState, Field, FormGrid, Input, MediaInput, Menu, MoneyInput, Switch, Thumb, useConfirm } from '../../ui';
import { STUDIO, STUDIO_INVALIDATE, moveItem, slugify } from './api';

const clean = (t) => ({ key: t.key, label: t.label, detail: t.detail || '', icon: t.icon || '', image: t.image || '' });

export default function ThreadsTab({ config, editing, setEditing }) {
  const confirm = useConfirm();
  const threads = (config?.threadTypes || []).map(clean);
  const defaultKey = config?.defaultThreadType || threads[0]?.key || '';
  const threadPrice = Number(config?.packaging?.thread) || 0;
  const [price, setPrice] = useState(String(threadPrice));
  // The settings load after the first render: show the saved price once it is known.
  useEffect(() => {
    setPrice(String(threadPrice));
  }, [threadPrice]);

  const save = useApiMutation((body) => apiSend('put', `${STUDIO}/config`, body), { invalidate: STUDIO_INVALIDATE, success: 'Threads saved.' });
  const saveList = (list, nextDefault = defaultKey) => {
    const keep = list.some((t) => t.key === nextDefault) ? nextDefault : list[0]?.key || '';
    return save.mutateAsync({ threadTypes: list.map(clean), defaultThreadType: keep });
  };

  async function askDelete(t) {
    if (threads.length <= 1) {
      await confirm({ title: 'Keep at least one thread', message: 'Customers need one thread to finish a bracelet. Add another thread first.', confirmLabel: 'OK' });
      return;
    }
    const ok = await confirm({
      title: `Delete “${t.label}”?`,
      message: `Customers can no longer choose it. Orders already placed keep it.${t.key === defaultKey ? ' It is the default, so the first remaining thread becomes the default.' : ''}`,
      confirmLabel: 'Delete thread',
      tone: 'danger',
    });
    if (ok) saveList(threads.filter((x) => x.key !== t.key));
  }

  const columns = [
    {
      key: 'label',
      header: 'Thread',
      render: (t) => (
        <div className="flex min-w-0 items-center gap-3">
          {t.image ? (
            <Thumb src={mediaUrl(t.image)} size={36} />
          ) : (
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/10 text-base">{t.icon || '≈'}</span>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2 truncate font-medium">
              {t.label}
              {t.key === defaultKey && <Badge tone="gold">Default</Badge>}
            </div>
            {t.detail && <div className="line-clamp-1 text-xs text-lilac">{t.detail}</div>}
          </div>
        </div>
      ),
    },
    { key: 'key', header: 'Key', hideBelow: 'md', render: (t) => <span className="font-mono text-xs text-lilac">{t.key}</span> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (t, i) => (
        <Menu
          label={`Actions for ${t.label}`}
          items={[
            { label: 'Edit', icon: Pencil, onClick: () => setEditing(t) },
            { label: 'Make default', icon: Star, disabled: t.key === defaultKey, onClick: () => saveList(threads, t.key) },
            { label: 'Move up', icon: ArrowUp, disabled: i === 0, onClick: () => saveList(moveItem(threads, i, i - 1)) },
            { label: 'Move down', icon: ArrowDown, disabled: i === threads.length - 1, onClick: () => saveList(moveItem(threads, i, i + 1)) },
            { label: 'Delete', icon: Trash2, tone: 'danger', onClick: () => askDelete(t) },
          ]}
        />
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-white/10 p-4">
        <Field label="Thread price" hint="Added to every bracelet, whichever thread is chosen.">
          {({ id }) => <MoneyInput id={id} value={price} onChange={setPrice} className="w-36" />}
        </Field>
        <Button
          size="sm"
          disabled={save.isPending || price === '' || Number(price) < 0 || Number(price) === threadPrice}
          onClick={() => save.mutate({ packaging: { thread: Number(price) || 0 } })}
        >
          Save price
        </Button>
        <span className="text-xs text-lilac">Now {money(threadPrice)} per bracelet.</span>
      </div>
      <DataTable
        columns={columns.map((c) => (c.key === 'actions' ? { ...c, render: (t) => c.render(t, threads.findIndex((x) => x.key === t.key)) } : c))}
        rows={threads.map((t) => ({ ...t, _id: t.key }))}
        loading={!config}
        empty={<EmptyState title="No threads yet" description="Add the threads customers can choose next to the charm." />}
      />
      <ThreadDrawer
        key={editing ? editing.key || 'new' : 'none'}
        thread={editing}
        threads={threads}
        isDefault={editing && editing !== 'new' && editing.key === defaultKey}
        onClose={() => setEditing(null)}
        onSave={async (row, makeDefault) => {
          const isNew = editing === 'new';
          const list = isNew ? [...threads, row] : threads.map((t) => (t.key === editing.key ? row : t));
          await saveList(list, makeDefault ? row.key : defaultKey);
          setEditing(null);
        }}
        saving={save.isPending}
      />
    </div>
  );
}

function ThreadDrawer({ thread, threads, isDefault, onClose, onSave, saving }) {
  const isNew = thread === 'new';
  const start = isNew || !thread ? { key: '', label: '', detail: '', icon: '', image: '' } : thread;
  const [row, setRow] = useState(start);
  const [makeDefault, setMakeDefault] = useState(Boolean(isDefault));
  const [error, setError] = useState('');
  const set = (patch) => setRow((r) => ({ ...r, ...patch }));

  const submit = () => {
    const label = row.label.trim();
    if (!label) return setError('Enter a name for the thread.');
    const key = isNew ? slugify(label) : row.key;
    if (!key) return setError('Use letters or numbers in the name.');
    if (isNew && threads.some((t) => t.key === key)) return setError('A thread with this name already exists.');
    setError('');
    onSave({ ...row, label, key, detail: row.detail.trim(), icon: row.icon.trim() }, makeDefault);
  };

  return (
    <Drawer
      open={Boolean(thread)}
      onClose={onClose}
      title={isNew ? 'New thread' : `Edit ${thread?.label || 'thread'}`}
      description="Shown next to the charm on the studio's charm & thread step."
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={saving} onClick={submit}>
            {isNew ? 'Add thread' : 'Save thread'}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Field label="Name" required error={error}>
          {({ id }) => <Input id={id} value={row.label} onChange={(e) => set({ label: e.target.value })} placeholder="e.g. Red sacred thread" autoFocus={isNew} />}
        </Field>
        <Field label="Short description" hint="One line under the name, e.g. “Free-size fit”.">
          {({ id }) => <Input id={id} value={row.detail} onChange={(e) => set({ detail: e.target.value })} />}
        </Field>
        <FormGrid>
          <Field label="Picture" hint="Shown on the thread card. Wins over the icon.">
            <MediaInput folder="studio" value={row.image} onChange={(x) => set({ image: x })} aspect="aspect-[4/3]" />
          </Field>
          <Field label="Icon" hint="An emoji or symbol, used when there is no picture.">
            {({ id }) => <Input id={id} value={row.icon} onChange={(e) => set({ icon: e.target.value })} placeholder="≈" className="w-24 text-lg" />}
          </Field>
        </FormGrid>
        <Switch checked={makeDefault} onChange={setMakeDefault} label="Default thread" description="Selected first for every new bracelet." />
        {!isNew && <p className="text-xs text-lilac">Key: <span className="font-mono">{row.key}</span> (saved with orders, cannot change).</p>}
      </div>
    </Drawer>
  );
}

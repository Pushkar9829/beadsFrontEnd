// Settings -> WhatsApp: customer messages (cart reminders, order confirmed, order shipped).
import { useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import { apiSend, useApiMutation, useApiQuery } from '../lib/query';
import { dateTime, relative } from '../lib/format';
import { Badge, Button, Card, CardHeader, DataTable, Field, FormGrid, Input, NumberInput, Select, Skeleton, Switch } from '../ui';

const KIND_LABEL = {
  cart_reminder: 'Cart reminder',
  cart_follow_up: 'Cart follow-up',
  order_confirmed: 'Order confirmed',
  order_shipped: 'Order shipped',
  test: 'Test',
};
const STATUS_TONE = { sent: 'success', failed: 'danger', skipped: 'warning' };

const MESSAGES = [
  { flag: 'cartReminder', template: 'cartReminderTemplate', kind: 'cart_reminder', label: 'Cart reminder', when: (s) => `${s.cartReminderMinutes} min after a signed-in customer leaves items in the bag` },
  { flag: 'cartFollowUp', template: 'cartFollowUpTemplate', kind: 'cart_follow_up', label: 'Cart follow-up', when: (s) => `${s.cartFollowUpHours} h after the bag was last changed, if still not ordered` },
  { flag: 'orderConfirmed', template: 'orderConfirmedTemplate', kind: 'order_confirmed', label: 'Order confirmed', when: () => 'when an online payment is received, or a cash-on-delivery order is placed' },
  { flag: 'orderShipped', template: 'orderShippedTemplate', kind: 'order_shipped', label: 'Order shipped', when: () => 'when the courier is booked, with the tracking link' },
];

export default function WhatsAppMessagesCard() {
  const q = useApiQuery('/admin/whatsapp/crm');
  const d = q.data;
  const [form, setForm] = useState(null);
  const [testKind, setTestKind] = useState('order_confirmed');
  const [testPhone, setTestPhone] = useState('');
  useEffect(() => {
    if (d?.settings) setForm(d.settings);
  }, [d?.settings]);

  const save = useApiMutation((body) => apiSend('put', '/admin/whatsapp/crm', body), {
    invalidate: ['/admin/whatsapp/crm'],
    success: 'Customer message settings saved.',
  });
  const test = useApiMutation(() => apiSend('post', '/admin/whatsapp/crm/test', { kind: testKind, phone: testPhone }), {
    invalidate: ['/admin/whatsapp/crm'],
    success: 'Test message sent. Check WhatsApp on that phone.',
  });

  if (q.isLoading || !d || !form) return <Skeleton className="h-60" />;
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const stats = d.last30Days || {};
  const toggleAll = (enabled) => save.mutate({ enabled });
  const saveDetails = () =>
    save.mutate({
      lang: form.lang,
      cartReminder: form.cartReminder,
      cartReminderMinutes: Number(form.cartReminderMinutes),
      cartReminderTemplate: form.cartReminderTemplate,
      cartFollowUp: form.cartFollowUp,
      cartFollowUpHours: Number(form.cartFollowUpHours),
      cartFollowUpTemplate: form.cartFollowUpTemplate,
      orderConfirmed: form.orderConfirmed,
      orderConfirmedTemplate: form.orderConfirmedTemplate,
      orderShipped: form.orderShipped,
      orderShippedTemplate: form.orderShippedTemplate,
    });

  return (
    <>
      <Card>
        <CardHeader
          title="Customer messages on WhatsApp"
          description="Automatic cart reminders and order updates. Each uses a template that must first be approved in Meta (WhatsApp Manager → Message templates). Only carts and orders after you switch this on are messaged; nothing is ever sent twice."
          actions={d.settings.enabled ? <Badge tone="success">On</Badge> : <Badge>Off</Badge>}
        />
        <Switch
          checked={Boolean(d.settings.enabled)}
          disabled={save.isPending || !d.configured}
          onChange={toggleAll}
          label="Send customer messages"
          description={
            !d.configured
              ? 'Needs the WhatsApp token and phone number ID on the server.'
              : d.settings.enabled
                ? `On since ${dateTime(d.settings.enabledAt)}.`
                : 'Switch on after Meta has approved the templates below. Use “Send test” first.'
          }
        />

        <div className="mt-5 space-y-4">
          {MESSAGES.map((m) => (
            <div key={m.flag} className="rounded-xl border border-white/10 p-4">
              <Switch checked={Boolean(form[m.flag])} onChange={(v) => set({ [m.flag]: v })} label={m.label} description={`Sent ${m.when(form)}.`} />
              <FormGrid className="mt-3">
                <Field label="Meta template name">
                  {({ id }) => <Input id={id} value={form[m.template] || ''} onChange={(e) => set({ [m.template]: e.target.value })} />}
                </Field>
                {m.flag === 'cartReminder' && (
                  <Field label="Send after (minutes)" hint="15 – 1440">
                    {({ id }) => <NumberInput id={id} min={15} max={1440} value={form.cartReminderMinutes} onChange={(v) => set({ cartReminderMinutes: v })} />}
                  </Field>
                )}
                {m.flag === 'cartFollowUp' && (
                  <Field label="Send after (hours)" hint="2 – 168">
                    {({ id }) => <NumberInput id={id} min={2} max={168} value={form.cartFollowUpHours} onChange={(v) => set({ cartFollowUpHours: v })} />}
                  </Field>
                )}
              </FormGrid>
              <p className="mt-2 text-xs text-lilac">
                Last 30 days: {stats[m.kind]?.sent || 0} sent
                {stats[m.kind]?.failed ? ` · ${stats[m.kind].failed} failed` : ''}
                {stats[m.kind]?.skipped ? ` · ${stats[m.kind].skipped} skipped (no number)` : ''}
              </p>
            </div>
          ))}
          <FormGrid>
            <Field label="Template language code" hint="As approved in Meta, e.g. en">
              {({ id }) => <Input id={id} value={form.lang || 'en'} onChange={(e) => set({ lang: e.target.value })} />}
            </Field>
          </FormGrid>
          <div className="flex justify-end">
            <Button variant="primary" loading={save.isPending} onClick={saveDetails}>
              Save message settings
            </Button>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader title="Send a test" description="Sends one message with sample values, to check a template is approved and reads well." />
        <FormGrid>
          <Field label="Message">
            {({ id }) => <Select id={id} value={testKind} onChange={(e) => setTestKind(e.target.value)} options={MESSAGES.map((m) => ({ value: m.kind, label: m.label }))} />}
          </Field>
          <Field label="WhatsApp number">
            {({ id }) => <Input id={id} value={testPhone} onChange={(e) => setTestPhone(e.target.value)} placeholder="98290 00000" inputMode="tel" />}
          </Field>
        </FormGrid>
        <div className="mt-3 flex justify-end">
          <Button icon={Send} loading={test.isPending} disabled={!testPhone.trim() || !d.configured} onClick={() => test.mutate()}>
            Send test
          </Button>
        </div>
      </Card>

      <Card padded={false}>
        <div className="p-5 pb-0">
          <CardHeader title="Latest customer messages" description="Numbers are masked. Kept for 90 days." />
        </div>
        <DataTable
          columns={[
            { key: 'createdAt', header: 'When', render: (r) => <span title={dateTime(r.createdAt)}>{relative(r.createdAt)}</span> },
            { key: 'kind', header: 'Message', render: (r) => KIND_LABEL[r.kind] || r.kind },
            { key: 'ref', header: 'For', render: (r) => r.ref || '—' },
            { key: 'to', header: 'Number', hideBelow: 'md', render: (r) => <span className="font-mono text-xs">{r.to || '—'}</span> },
            { key: 'status', header: 'Result', render: (r) => <Badge tone={STATUS_TONE[r.status] || 'neutral'}>{r.status}</Badge> },
            { key: 'error', header: 'Note', hideBelow: 'md', render: (r) => <span className="line-clamp-2 max-w-xs text-xs text-lilac">{r.error || '—'}</span> },
          ]}
          rows={d.recent || []}
          empty={<p className="p-6 text-sm text-lilac">No customer messages yet.</p>}
        />
      </Card>
    </>
  );
}

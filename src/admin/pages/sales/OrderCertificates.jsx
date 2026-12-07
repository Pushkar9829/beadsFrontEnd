// Admin -> Order -> "Crystal certificates": upload a PDF or image certificate for the order or one item.
// The customer sees them under Account -> Orders.
import { useRef, useState } from 'react';
import { FileText, ImageIcon, Trash2, Upload } from 'lucide-react';
import { mediaUrl } from '../../../api/client';
import { apiSend, useApiMutation } from '../../lib/query';
import { Button, Card, CardHeader, Field, FormGrid, Input, Select, useConfirm } from '../../ui';
import { ORDER_INVALIDATE, lineName } from './helpers';

const ACCEPT = 'application/pdf,image/jpeg,image/png,image/webp';
const MAX_MB = 20;

export default function OrderCertificates({ order }) {
  const confirm = useConfirm();
  const fileRef = useRef(null);
  const [title, setTitle] = useState('');
  const [itemIndex, setItemIndex] = useState('');
  const [file, setFile] = useState(null);
  const certificates = order.certificates || [];
  const items = order.items || [];
  const base = `/orders/admin/${order._id}/certificates`;

  const upload = useApiMutation(
    () => {
      const form = new FormData();
      form.append('file', file);
      if (title.trim()) form.append('title', title.trim());
      if (itemIndex !== '') form.append('itemIndex', itemIndex);
      return apiSend('post', base, form, { timeout: 120000 });
    },
    {
      invalidate: ORDER_INVALIDATE,
      success: 'Certificate added. The customer can download it once the order is delivered.',
      onSuccess: () => {
        setFile(null);
        setTitle('');
        setItemIndex('');
        if (fileRef.current) fileRef.current.value = '';
      },
    }
  );
  const remove = useApiMutation((id) => apiSend('delete', `${base}/${id}`), { invalidate: ORDER_INVALIDATE, success: 'Certificate removed.' });

  const pick = (e) => {
    const f = e.target.files?.[0] || null;
    if (f && f.size > MAX_MB * 1024 * 1024) {
      e.target.value = '';
      setFile(null);
      window.alert(`That file is larger than ${MAX_MB} MB.`);
      return;
    }
    setFile(f);
  };

  const onRemove = async (cert) => {
    const ok = await confirm({ title: 'Remove this certificate?', message: `"${cert.title}" will no longer be available to the customer.`, confirmLabel: 'Remove', tone: 'danger' });
    if (ok) remove.mutate(cert._id);
  };

  return (
    <Card>
      <CardHeader title="Crystal certificates" description="PDF or image of the lab / authenticity certificate. Upload any time; it unlocks for the customer (My Account → Certificates) automatically when the order is Delivered." />
      {certificates.length > 0 ? (
        <ul className="mb-4 divide-y divide-white/[0.06] rounded-lg border border-white/10">
          {certificates.map((cert) => (
            <li key={cert._id} className="flex items-center gap-3 px-3 py-2.5">
              {cert.fileType === 'image' ? <ImageIcon size={16} className="shrink-0 text-gold" /> : <FileText size={16} className="shrink-0 text-gold" />}
              <div className="min-w-0 flex-1">
                <a href={mediaUrl(cert.url)} target="_blank" rel="noreferrer" className="block truncate text-sm text-ivory hover:text-gold hover:underline">
                  {cert.title}
                </a>
                <p className="truncate text-xs text-lilac">{cert.itemName ? `For: ${cert.itemName}` : 'Whole order'}</p>
              </div>
              <Button size="sm" variant="ghost" icon={Trash2} aria-label={`Remove ${cert.title}`} disabled={remove.isPending} onClick={() => onRemove(cert)} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="mb-4 text-sm text-lilac">No certificates yet.</p>
      )}

      <FormGrid>
        <Field label="Certificate for">
          {({ id }) => (
            <Select
              id={id}
              value={itemIndex}
              onChange={(e) => setItemIndex(e.target.value)}
              placeholder="Whole order"
              options={items.map((item, i) => ({ value: String(i), label: `${lineName(item)}${item.quantity > 1 ? ` × ${item.quantity}` : ''}` }))}
            />
          )}
        </Field>
        <Field label="Title" hint="Optional, e.g. IGI certificate – Lapis lazuli">
          {({ id }) => <Input id={id} value={title} maxLength={140} onChange={(e) => setTitle(e.target.value)} placeholder="Certificate of authenticity" />}
        </Field>
      </FormGrid>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <input ref={fileRef} type="file" accept={ACCEPT} onChange={pick} className="max-w-full text-xs text-lilac file:mr-3 file:rounded-md file:border-0 file:bg-white/10 file:px-3 file:py-1.5 file:text-ivory" />
        <Button size="sm" variant="primary" icon={Upload} disabled={!file || upload.isPending} loading={upload.isPending} onClick={() => upload.mutate()}>
          Upload certificate
        </Button>
      </div>
    </Card>
  );
}

import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Award, Compass, LogOut, MapPin, Package, Sparkles, User } from 'lucide-react';
import api, { mediaUrl } from '../api/client';
import { useAuthStore } from '../store/authStore';
import { useCartStore } from '../store/cartStore';
import { useWishlistStore } from '../store/wishlistStore';
import Spinner from '../components/ui/Spinner';
import GemVisual from '../components/ui/GemVisual';
import { fillCopy } from '../lib/homeContent';
import { formatInr } from '../lib/format';
import { itemMeta } from '../lib/cartItems';
import { useSite } from '../store/contentStore';
import { isStaff } from '../lib/staff';
import { startCashfreeCheckout } from '../lib/cashfree';
import { RETURN_REASONS } from '../lib/returnReasons';
import AddressBook from '../components/account/AddressBook';
import MyKundli from '../components/account/MyKundli';
import { showToast } from '../components/layout/QuickToast';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function openCertificate(order, user) {
  const when = order.createdAt ? new Date(order.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const rows = (order.items || [])
    .map((item) => {
      const snap = item.snapshot || {};
      const name = snap.name || snap.engravingName || snap.intention?.name || 'Item';
      const qty = item.quantity || 1;
      const amount = formatInr(item.lineTotal ?? (item.unitPrice || 0) * qty);
      return `<tr><td>${escapeHtml(name)}</td><td>${qty}</td><td>${escapeHtml(amount)}</td></tr>`;
    })
    .join('');
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Certificate ${escapeHtml(order.orderNumber || '')}</title>
<style>
  body { margin: 0; background: #F6EEDD; color: #2A1608; font-family: Georgia, 'Times New Roman', serif; }
  .sheet { max-width: 720px; margin: 32px auto; padding: 48px 44px; border: 2px solid #B08A3E; background: #FBF6EA; }
  .kicker { letter-spacing: 0.28em; text-transform: uppercase; font-size: 12px; color: #9A7432; font-family: Arial, sans-serif; }
  h1 { font-weight: 500; font-size: 36px; margin: 10px 0 4px; }
  p { font-size: 17px; line-height: 1.6; }
  table { width: 100%; border-collapse: collapse; margin-top: 18px; font-family: Arial, sans-serif; font-size: 14px; }
  th, td { text-align: left; padding: 8px 0; border-bottom: 1px solid rgba(120, 90, 40, 0.2); }
  .total { margin-top: 16px; font-size: 18px; }
  @media print { body { background: #fff; } .sheet { margin: 0; border-color: #B08A3E; } }
</style></head><body><div class="sheet">
  <div class="kicker">Kuberstones</div>
  <h1>Certificate of purchase</h1>
  <p>This certifies that <strong>${escapeHtml(user?.name || 'the bearer')}</strong> purchased the pieces listed below from Kuberstones.</p>
  <p>Order ${escapeHtml(order.orderNumber || '')}${when ? ` · ${escapeHtml(when)}` : ''}</p>
  <table><thead><tr><th>Piece</th><th>Qty</th><th>Amount</th></tr></thead><tbody>${rows}</tbody></table>
  <p class="total">Total ${escapeHtml(formatInr(order.total))}</p>
  <p>Keep this certificate with the piece. It records the purchase on your Kuberstones account.</p>
</div></body></html>`;
  const win = window.open('', '_blank', 'noopener,width=820,height=900');
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
}

const STATUS_LABEL = {
  pending_payment: 'Awaiting Payment',
  paid: 'Paid',
  processing: 'Processing',
  packed: 'Packed',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  returned: 'Returned',
};
const TABS = [
  { id: 'orders', label: 'Sacred Orders', key: 'tabOrders', Icon: Package },
  // Every crystal certificate the atelier uploaded on the customer's orders, in one place.
  { id: 'certificates', label: 'Certificates', key: 'tabCertificates', Icon: Award },
  // Source tab "Vedic Guidance" (AuthPage.jsx 350), now backed by the free Kundli.
  { id: 'kundli', label: 'My Kundli', key: 'tabKundli', Icon: Compass },
  { id: 'profile', label: 'Personal Dossier', key: 'tabProfile', Icon: User },
];

/** All certificates from all orders, newest order first. */
function CertificateList({ orders }) {
  const certs = orders.flatMap((o) => (o.certificates || []).map((cert) => ({ ...cert, orderNumber: o.orderNumber, placedAt: o.createdAt })));
  if (!certs.length) {
    return (
      <div className="acct-panel acct-empty">
        <h3 className="acct-panel-t">No certificates yet.</h3>
        <p className="acct-muted">When the atelier uploads the certificate for a crystal you bought, it appears here to view and download.</p>
      </div>
    );
  }
  return (
    <div className="acct-panel">
      <h3 className="acct-panel-t">Crystal certificates</h3>
      <div className="acct-order-certs">
        <ul>
          {certs.map((cert) => (
            <li key={cert._id}>
              <a href={mediaUrl(cert.url)} target="_blank" rel="noreferrer" download className="acct-order-cert">
                <span aria-hidden>{cert.fileType === 'image' ? '🖼' : '📄'}</span>
                <span>
                  {cert.title}
                  {cert.itemName ? <small> · {cert.itemName}</small> : null}
                  <small> · Order {cert.orderNumber}</small>
                </span>
                <span className="acct-order-cert-dl">View / download</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export default function AccountPage() {
  const site = useSite();
  const page = site.pages.account;
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const onLogout = useCartStore((s) => s.onLogout);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [params, setParams] = useSearchParams();
  const placed = params.get('placed');
  const fromCashfree = params.get('cf') === '1';
  const [returnFor, setReturnFor] = useState(null);
  const [returnReason, setReturnReason] = useState('');
  const [returnCode, setReturnCode] = useState('wrong_product');
  const [returnType, setReturnType] = useState('return');
  const [returnNote, setReturnNote] = useState({ id: '', text: '' });
  const [trackNote, setTrackNote] = useState({ id: '', text: '' });
  const wishCount = useWishlistStore((s) => s.items.length);
  const [tab, setTab] = useState(() => {
    if (typeof window !== 'undefined' && window.location.hash === '#addresses') return 'profile';
    return TABS.some((t) => t.id === params.get('tab')) ? params.get('tab') : 'orders';
  });
  // ?tab= is followed on every navigation (e.g. the home Kundli modal linking to /account?tab=kundli while
  // the account page is already open), and a tab click writes it back so the two stay in step.
  const tabParam = params.get('tab');
  useEffect(() => {
    if (TABS.some((t) => t.id === tabParam)) setTab(tabParam);
  }, [tabParam]);
  const selectTab = (id) => {
    setTab(id);
    if (tabParam === id) return;
    const next = new URLSearchParams(params);
    next.set('tab', id);
    setParams(next, { replace: true });
  };

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    api
      .get('/orders/mine')
      .then(async ({ data }) => {
        const list = data.orders || [];
        setOrders(list);
        if (fromCashfree && placed) {
          const match = list.find((o) => o.orderNumber === placed && o.payment?.method === 'gateway' && o.payment?.status !== 'paid');
          if (match) {
            try {
              const { data: verified } = await api.post(`/orders/${match._id}/cashfree/verify`);
              setOrders((prev) => prev.map((o) => (o._id === match._id ? verified.order : o)));
            } catch {
              /* keep pending */
            }
          }
        }
      })
      .catch(() => setOrders([]))
      .finally(() => setLoading(false));
  }, [user, fromCashfree, placed]);

  useEffect(() => {
    if (!user || window.location.hash !== '#addresses') return;
    document.getElementById('addresses')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [user]);

  // Source: beeds_ecommerce/src/pages/AuthPage.jsx account view (lines 150-684): breadcrumbs, member banner with
  // stats, tabs, order cards, dossier. Styles: styles/atelier/commerce.css "Account".
  return (
    <div className="acct-page">
      <div className="container-custom">
        <nav className="acct-crumbs" aria-label="Breadcrumb">
          <Link to="/">Home</Link>
          <span>/</span>
          <span className="is-on">{page.crumbLabel || 'Sanctuary Account'}</span>
        </nav>

        <div className="acct-hero">
          <div className="acct-hero-row">
            <div className="acct-id">
              <div className="acct-avatar">
                <div>{(user.name || 'K').charAt(0).toUpperCase()}</div>
              </div>
              <div>
                <div className="acct-chip-row">
                  <span className="acct-chip">
                    <Sparkles size={11} /> {page.memberLabel || 'Member'}
                  </span>
                  {user.createdAt && <span className="acct-since">· Member since {new Date(user.createdAt).getFullYear()}</span>}
                </div>
                <h1 className="acct-name">
                  {page.greeting || 'Namaste,'} {user.name}
                </h1>
                <p className="acct-contact">
                  {user.phone}{user.whatsappVerified && ' · WhatsApp verified'}
                </p>
              </div>
            </div>
            <div className="acct-actions">
              {isStaff(user) && (
                <Link to="/admin" className="btn-outline acct-btn-o">
                  Admin
                </Link>
              )}
              <Link to={page.designTo || '/customize'} className="btn-gold acct-btn">
                <Sparkles size={14} /> {page.designAction || 'Design In Atelier'}
              </Link>
              <button
                type="button"
                className="btn-outline acct-btn-o"
                onClick={async () => {
                  await logout();
                  onLogout();
                  showToast('You have safely exited the Sanctuary', 'muted');
                }}
              >
                <LogOut size={14} /> Sign Out
              </button>
            </div>
          </div>

          <div className="acct-stats">
            <div>
              <span className="acct-stat-k">{page.statOrders || 'Orders'}</span>
              <div className="acct-stat-v">{loading ? '—' : orders.length}</div>
            </div>
            <div>
              <span className="acct-stat-k">{page.statWishlist || 'Sacred Wishlist'}</span>
              <div className="acct-stat-v is-gold">{wishCount} saved</div>
            </div>
            <div>
              <span className="acct-stat-k">{page.statAddresses || 'Saved Addresses'}</span>
              <div className="acct-stat-v is-s">
                <MapPin size={15} /> {(user.addresses || []).length}
              </div>
            </div>
          </div>
        </div>

        <div className="acct-tabs" role="tablist">
          {TABS.map(({ id, label, key, Icon }) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} className={`acct-tab${tab === id ? ' is-on' : ''}`} onClick={() => selectTab(id)}>
              <Icon size={15} />
              {page[key] || label}
            </button>
          ))}
        </div>

        {placed && (
          <div className="acct-placed">
            <span className="acct-placed-k">{page.placedKicker || 'Order placed'}</span>
            <p className="acct-muted">{fillCopy(page.placedBody, { number: placed })}</p>
          </div>
        )}

        {tab === 'kundli' && <MyKundli shopTo={site.kundali?.to || '/shop'} />}

        {tab === 'profile' && (
          <div className="acct-profile">
            <div className="acct-panel">
              <h3 className="acct-panel-t">Sanctuary Member Dossier</h3>
              <div className="acct-dossier">
                <div>
                  <label className="acct-label" htmlFor="acct-name">Full Name</label>
                  <input id="acct-name" type="text" className="acct-input" value={user.name || ''} readOnly />
                </div>
                <div>
                  <label className="acct-label" htmlFor="acct-phone">WhatsApp number (sign-in)</label>
                  <input id="acct-phone" type="text" className="acct-input" value={user.phone || ''} readOnly />
                </div>
              </div>
            </div>
            <AddressBook />
          </div>
        )}

        {tab === 'certificates' &&
          (loading ? (
            <Spinner />
          ) : (
            <CertificateList orders={orders} />
          ))}

        {tab === 'orders' &&
          (loading ? (
            <Spinner />
          ) : orders.length === 0 ? (
            <div className="acct-panel acct-empty">
              <h3 className="acct-panel-t">{page.empty?.title || 'No orders yet.'}</h3>
              {page.empty?.copy && <p className="acct-muted">{page.empty.copy}</p>}
              {page.empty?.primaryCta?.to && (
                <Link to={page.empty.primaryCta.to} className="btn-gold acct-btn">
                  {String(page.empty.primaryCta.label || 'Shop all').replace(/\s*→\s*$/, '')}
                </Link>
              )}
            </div>
          ) : (
            <div className="acct-orders">
              {orders.map((o) => {
                const tone = o.status === 'delivered' ? 'is-ok' : ['cancelled', 'returned'].includes(o.status) ? 'is-off' : '';
                const extras = [
                  o.payment?.method === 'gateway' ? `Cashfree · ${o.payment?.status || 'pending'}` : '',
                  o.couponCode ? `Coupon ${o.couponCode}` : '',
                  o.offerName ? `Offer ${o.offerName}` : '',
                  o.discount ? `Discount ${formatInr(o.discount)}` : '',
                  o.shippingFee != null ? `Ship ${formatInr(o.shippingFee)}` : '',
                  o.tax ? `GST ${formatInr(o.tax)}` : '',
                ].filter(Boolean);
                return (
                  <article key={o._id} className="acct-order">
                    <div className="acct-order-head">
                      <div className="acct-order-id">
                        <span className="acct-order-n">{o.orderNumber}</span>
                        <span className="acct-order-date">Placed on {new Date(o.createdAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}</span>
                      </div>
                      <div className={`acct-order-status ${tone}`}>
                        <span className="acct-dot" />
                        <span>{STATUS_LABEL[o.status] || String(o.status || '').replace('_', ' ')}</span>
                      </div>
                    </div>

                    <div className="acct-order-items">
                      {(o.items || []).map((item, idx) => {
                        const snap = item.snapshot || {};
                        const name = snap.name || snap.engravingName || snap.intention?.name || 'Item';
                        const spec = [
                          item.kind === 'custom_bracelet' ? itemMeta(item) : '',
                          `Qty ${item.quantity || 1}`,
                        ].filter(Boolean).join(' · ');
                        return (
                          <div key={item._id || idx} className="acct-order-item">
                            <GemVisual color={snap.colorHex || snap.beads?.[0]?.colorHex} image={snap.image} className="acct-order-img" name={name} />
                            <div className="acct-order-info">
                              <h4 className="acct-order-name">{name}</h4>
                              <p className="acct-order-spec">{spec}</p>
                            </div>
                            <div>
                              <span className="acct-order-price">{formatInr(item.lineTotal ?? (item.unitPrice || 0) * (item.quantity || 1))}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {(o.certificates || []).length > 0 && (
                      <div className="acct-order-certs">
                        <span className="acct-order-certs-h">Crystal certificates</span>
                        <ul>
                          {o.certificates.map((cert) => (
                            <li key={cert._id}>
                              <a href={mediaUrl(cert.url)} target="_blank" rel="noreferrer" download className="acct-order-cert">
                                <span aria-hidden>{cert.fileType === 'image' ? '🖼' : '📄'}</span>
                                <span>
                                  {cert.title}
                                  {cert.itemName ? <small> · {cert.itemName}</small> : null}
                                </span>
                                <span className="acct-order-cert-dl">View / download</span>
                              </a>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="acct-order-foot">
                      <div>
                        <span className="acct-muted-i">Total: </span>
                        <strong className="acct-order-total">{formatInr(o.total)}</strong>
                        {extras.length > 0 && <span className="acct-muted-i acct-gap">· {extras.join(' · ')}</span>}
                        {o.shipment?.waybill && (
                          <span className="acct-muted-i acct-gap">
                            · Tracking: {o.shipment.carrier ? `${o.shipment.carrier.toUpperCase()}-` : ''}
                            {o.shipment.waybill}
                            {o.shipment.lastStatus ? ` · ${o.shipment.lastStatus}` : ''}
                          </span>
                        )}
                        {o.shipment?.returnWaybill && <span className="acct-muted-i acct-gap">· Return pickup {o.shipment.returnWaybill}</span>}
                      </div>

                      <div className="acct-order-acts">
                        {['paid', 'processing', 'packed', 'shipped', 'delivered'].includes(o.status) && (
                          <button type="button" className="acct-order-btn" onClick={() => openCertificate(o, user)}>
                            Purchase receipt
                          </button>
                        )}
                        {o.shipment?.trackingUrl && (
                          <a href={o.shipment.trackingUrl} className="acct-order-btn" target="_blank" rel="noreferrer">
                            Track Parcel
                          </a>
                        )}
                        {o.shipment?.returnTrackingUrl && (
                          <a href={o.shipment.returnTrackingUrl} className="acct-order-btn" target="_blank" rel="noreferrer">
                            Track return
                          </a>
                        )}
                        {o.shipment?.waybill && (
                          <button
                            type="button"
                            className="acct-order-btn"
                            onClick={async () => {
                              try {
                                const { data } = await api.post(`/orders/${o._id}/track`);
                                setOrders((prev) => prev.map((row) => (row._id === o._id ? data.order : row)));
                                setTrackNote({ id: o._id, text: data.tracking?.forward?.currentStatus || 'Tracking updated.' });
                              } catch (err) {
                                setTrackNote({ id: o._id, text: err.message || 'Could not track.' });
                              }
                            }}
                          >
                            Refresh tracking
                          </button>
                        )}
                        {o.payment?.method === 'gateway' && o.payment?.status !== 'paid' && o.payment?.status !== 'refunded' && (
                          <button
                            type="button"
                            className="acct-order-btn"
                            onClick={async () => {
                              try {
                                const { data } = await api.post(`/orders/${o._id}/cashfree/retry`);
                                if (data.paid) {
                                  setOrders((prev) => prev.map((row) => (row._id === o._id ? data.order : row)));
                                  return;
                                }
                                await startCashfreeCheckout(data.cashfree);
                                const verified = await api.post(`/orders/${o._id}/cashfree/verify`);
                                setOrders((prev) => prev.map((row) => (row._id === o._id ? verified.data.order : row)));
                              } catch (err) {
                                setReturnNote({ id: o._id, text: err.message || 'Could not resume Cashfree.' });
                              }
                            }}
                          >
                            Pay with Cashfree
                          </button>
                        )}
                        {['shipped', 'delivered'].includes(o.status) && returnFor !== o._id && (
                          <button
                            type="button"
                            className="acct-order-btn"
                            onClick={() => {
                              setReturnFor(o._id);
                              setReturnNote({ id: '', text: '' });
                            }}
                          >
                            Request return or exchange
                          </button>
                        )}
                      </div>
                    </div>
                    {trackNote.id === o._id && trackNote.text && <p className="acct-muted">{trackNote.text}</p>}

                    {['shipped', 'delivered'].includes(o.status) && returnFor === o._id && (
                      <form
                        className="acct-return"
                        onSubmit={async (e) => {
                          e.preventDefault();
                          setReturnNote({ id: '', text: '' });
                          try {
                            await api.post(`/orders/${o._id}/return`, {
                              type: returnType,
                              reasonCode: returnCode,
                              reason: returnReason || undefined,
                            });
                            setReturnNote({ id: o._id, text: `${returnType === 'exchange' ? 'Exchange' : 'Return'} requested. We will review it shortly.` });
                            setReturnFor(null);
                            setReturnReason('');
                          } catch (err) {
                            setReturnNote({ id: o._id, text: err.message || 'Could not request return.' });
                          }
                        }}
                      >
                        <div className="acct-return-types">
                          <label className={`acct-choice${returnType === 'return' ? ' is-on' : ''}`}>
                            <input type="radio" checked={returnType === 'return'} onChange={() => setReturnType('return')} />
                            Return / refund
                          </label>
                          <label className={`acct-choice${returnType === 'exchange' ? ' is-on' : ''}`}>
                            <input type="radio" checked={returnType === 'exchange'} onChange={() => setReturnType('exchange')} />
                            Exchange
                          </label>
                        </div>
                        <select className="acct-input" aria-label="Reason" value={returnCode} onChange={(e) => setReturnCode(e.target.value)}>
                          {RETURN_REASONS.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.label}
                            </option>
                          ))}
                        </select>
                        <textarea className="acct-input" placeholder="Add order details or photos note (optional)" value={returnReason} onChange={(e) => setReturnReason(e.target.value)} />
                        <p className="acct-hint">
                          Personalized or customized pieces are not eligible for change of mind once preparation has started. Natural variation is not a defect.
                        </p>
                        <div className="acct-form-acts">
                          <button type="submit" className="btn-gold acct-btn">Submit return</button>
                          <button type="button" className="btn-outline acct-btn-o" onClick={() => setReturnFor(null)}>Cancel</button>
                        </div>
                      </form>
                    )}
                    {returnNote.id === o._id && returnNote.text && <p className="acct-muted">{returnNote.text}</p>}
                  </article>
                );
              })}
            </div>
          ))}
      </div>
    </div>
  );
}

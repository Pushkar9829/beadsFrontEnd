import { Suspense, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Header from './Header';
import BootScreen from './BootScreen';
import { NFooter } from '../home/nocturne/Nocturne';
import '../home/nocturne/nocturne.css';
import '../home/nocturne/commerce.css';
import '../../styles/atelier/index.css';
import ScrollExperience from './ScrollExperience';
import QuickToast from './QuickToast';
import { useSite, useContentStore } from '../../store/contentStore';
import { useSettingsStore, useBrand } from '../../store/settingsStore';
import { useBootStore } from '../../store/bootStore';
import useRefreshOnView from '../../hooks/useRefreshOnView';

const HEX = /^#[0-9a-f]{3,8}$/i;

/** Buy-button colours chosen in Admin → Content → Product page, as CSS variables for every page. */
function buyButtonVars(copy = {}) {
  const vars = {};
  if (HEX.test(copy.cartColor || '')) vars['--ks-cart'] = copy.cartColor;
  if (HEX.test(copy.buyColor || '')) vars['--ks-buy'] = copy.buyColor;
  if (HEX.test(copy.buyTextColor || '')) vars['--ks-buy-text'] = copy.buyTextColor;
  return vars;
}

export default function StoreLayout() {
  const { pathname } = useLocation();
  const site = useSite();
  const brand = useBrand();
  const markPageReady = useBootStore((s) => s.markPageReady);
  const loadContent = useContentStore((s) => s.load);
  const loadSettings = useSettingsStore((s) => s.load);

  useRefreshOnView((force) => {
    loadContent(force);
    loadSettings(force);
  });

  useEffect(() => {
    loadContent();
    loadSettings();
  }, [pathname, loadContent, loadSettings]);

  // The home page reports ready once its data is in; every other page is ready on arrival.
  useEffect(() => {
    if (pathname !== '/') markPageReady();
  }, [pathname, markPageReady]);

  return (
    <div className="relative flex min-h-screen flex-col" style={buyButtonVars(site.pages?.product)}>
      <BootScreen />
      <Header />
      <main className="flex-1">
        {/* Pages load on demand; a dark full-height block holds the footer down meanwhile. */}
        <Suspense fallback={<div className="nx nx-page nx-loading" aria-busy="true" />}>
          <Outlet />
        </Suspense>
      </main>
      <NFooter footer={site.footer} brandName={brand.display || 'KUBERSTONES'} />
      <QuickToast />
      <ScrollExperience />
    </div>
  );
}

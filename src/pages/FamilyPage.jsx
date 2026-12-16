import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import api, { mediaUrl } from '../api/client';
import { fillCopy, houseMeta } from '../lib/homeContent';
import { useSite } from '../store/contentStore';
import { useBrand, pageTitle } from '../store/settingsStore';
import SeoHead from '../components/SeoHead';
import { HOUSE_IMAGES } from '../components/home/nocturne/Nocturne';
import { CatEmpty, CollectionTiles, GridSkeleton, heroMeta, PageHero, ProductListing, StudioAction } from '../components/home/nocturne/Listing';

export default function FamilyPage() {
  const site = useSite();
  const brand = useBrand();
  const page = site.pages.family;
  const family = useLocation().pathname.replace(/^\//, '').replace(/\/$/, '');
  const meta = houseMeta(site, family);
  const [tree, setTree] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    Promise.all([api.get('/categories', { params: { family } }), api.get('/products', { params: { family } })])
      .then(([c, p]) => {
        if (!alive) return;
        setTree(c.data.tree || []);
        setProducts(p.data.products || []);
      })
      .catch(() => {})
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [family]);

  const title = meta?.name || family;
  const bannerTitle = meta?.bannerTitle?.trim() || title;
  const look = { titleSize: meta?.bannerTitleSize, align: meta?.bannerAlign, titleColor: meta?.bannerTitleColor, darkness: meta?.bannerDarkness };
  // Banner: the house's own category image (Catalog → Categories, e.g. "Crystals") wins, then the
  // house image from Content → Houses, then the built-in photo.
  const categoryImage = tree[0]?.slug === family ? tree[0]?.image : '';
  const heroImage = categoryImage ? mediaUrl(categoryImage) : meta?.image ? mediaUrl(meta.image) : HOUSE_IMAGES[family];
  const children = useMemo(() => tree[0]?.children || [], [tree]);

  // Count products and borrow a photo for each sub-collection (categories have no image of their own).
  const subs = useMemo(
    () =>
      children.map((c) => {
        const inCat = products.filter((p) => (p.categoryId?.slug || p.categoryId) === c.slug || String(p.categoryId?._id || p.categoryId) === String(c._id));
        const studio = c.slug === 'customize-your-bracelet';
        return {
          key: c._id,
          to: studio ? '/customize' : `/c/${c.slug}`,
          title: c.name,
          body: c.description,
          image: c.image ? mediaUrl(c.image) : inCat[0]?.images?.[0] ? mediaUrl(inCat[0].images[0]) : heroImage,
          count: studio ? null : inCat.length,
          kicker: studio ? 'Studio' : undefined,
        };
      }),
    [children, products, heroImage]
  );

  const chips = useMemo(
    () =>
      children
        .map((c) => ({ value: c.slug, label: c.name, count: products.filter((p) => p.categoryId?.slug === c.slug).length }))
        .filter((c) => c.count > 0),
    [children, products]
  );
  const filterBy = useCallback((p, slug) => p.categoryId?.slug === slug, []);
  // Admin "Pieces body" copy: screen-reader only (the source has no visible line here).
  const piecesBody = fillCopy(page.piecesBody, { count: products.length, pieces: products.length === 1 ? 'piece' : 'pieces' });

  return (
    <div className="nx nx-page">
      <SeoHead title={pageTitle(title, brand)} description={meta?.blurb} keywords={brand.seo?.keywords} image={brand.seo?.ogImage} noIndex={brand.seo?.noIndex} />
      <PageHero
        image={loading ? undefined : heroImage}
        crumbs={[{ label: 'Home', to: '/' }, { label: title }]}
        eyebrow={meta?.roman ? `House ${meta.roman}` : 'The house'}
        title={bannerTitle}
        body={meta?.blurb}
        meta={loading ? [] : heroMeta(products.length)}
        actions={<StudioAction site={site} />}
        look={look}
      />

      {loading ? (
        <GridSkeleton />
      ) : (
        <ProductListing
          eyebrow={page.piecesEyebrow}
          title={page.piecesTitle || 'Pieces'}
          products={products}
          chips={chips}
          filterBy={filterBy}
          empty={<CatEmpty block={page.empty} />}
        >
          <CollectionTiles inline eyebrow={page.tilesEyebrow || 'Inside the house'} title={`${title} collections`} items={subs} />
        </ProductListing>
      )}
      {!loading && products.length > 0 && piecesBody && <p className="sr-only">{piecesBody}</p>}
    </div>
  );
}

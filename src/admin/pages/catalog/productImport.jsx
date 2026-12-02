// Bulk listing from Excel: the downloadable template and the results window for Admin -> Products.
import { Link } from 'react-router-dom';
import { apiSend } from '../../lib/query';
import { Badge, Button, Modal } from '../../ui';

const COLUMNS = [
  ['Product Name', 'Required. Shown on the store.'],
  ['Price', 'Required. Selling price in rupees, e.g. 1299.'],
  ['MRP', 'Optional. Higher "was" price shown struck through.'],
  ['Category', 'Optional. Copy a name from the Categories sheet, e.g. KUBERSTONES MALL.'],
  ['Family', 'Optional when the category has one family: crystals, rudraksha, gemstones or others.'],
  ['Stock', 'Optional. Pieces available. Empty = 0 for a new product (unchanged when updating).'],
  ['SKU', 'Optional. Your product code. A row with an existing SKU UPDATES that product instead of adding a new one.'],
  ['Short Description', 'Optional. One line for product cards.'],
  ['Description', 'Optional. Full text for the product page.'],
  ['Benefits', 'Optional. Separate with | e.g. Calm | Focus | Protection (up to 8).'],
  ['Images', 'Optional. File names of pictures already uploaded in Admin → Media (e.g. tiger-eye.jpg), or full web links. Separate several with |. The first is the cover.'],
  ['Active', 'Optional. yes = visible on the store (default), no = hidden.'],
  ['Featured', 'Optional. yes = shown in the homepage featured rail.'],
];

/** Downloads kuberstones-bulk-listing.xlsx: Products (headers + examples), Instructions and Categories. */
export async function downloadTemplate() {
  const XLSX = await import('xlsx');
  let categories = [];
  try {
    const data = await apiSend('get', '/categories/admin/all');
    categories = data?.categories || data?.items || [];
  } catch {
    /* template still works without the list */
  }
  const catName = (slugRx, fallback) => categories.find((c) => slugRx.test(c.slug || ''))?.name || fallback;
  const mall = catName(/mall/, 'KUBERSTONES MALL');
  const headers = COLUMNS.map(([h]) => h);
  const examples = [
    ['Tiger Eye Bracelet (example – delete this row)', 1299, 1599, mall, 'crystals', 10, 'KS-TIGER-01', 'Courage and focus stone', 'Hand-strung 8 mm tiger eye beads.', 'Courage | Focus | Grounding', 'tiger-eye.jpg', 'yes', 'no'],
    ['Five Mukhi Rudraksha Mala (example – delete this row)', 2100, '', catName(/rudraksha/, 'Rudraksha'), 'rudraksha', 5, '', '', '', 'Peace | Health', '', 'yes', 'no'],
  ];
  const products = XLSX.utils.aoa_to_sheet([headers, ...examples]);
  products['!cols'] = headers.map((h) => ({ wch: Math.max(14, h.length + 4) }));
  products['!cols'][0] = { wch: 46 };
  const instructions = XLSX.utils.aoa_to_sheet([
    ['How to list products in bulk'],
    ['1. Fill one row per product on the "Products" sheet (keep the header row). Delete the two example rows.'],
    ['2. Upload product photos first in Admin → Media, then type their file names in the Images column.'],
    ['3. Save the file and use "Upload Excel" on Admin → Products. Rows with problems are listed with their row number; fix them and upload again.'],
    ['4. Uploading the same SKU again updates that product (price, stock, text) instead of adding a copy.'],
    [],
    ['Column', 'What to fill'],
    ...COLUMNS,
  ]);
  instructions['!cols'] = [{ wch: 20 }, { wch: 110 }];
  const catSheet = XLSX.utils.aoa_to_sheet([
    ['Category name (copy exactly)', 'Families'],
    ...categories.map((c) => [c.name, (Array.isArray(c.family) ? c.family : [c.family]).filter(Boolean).join(', ')]),
  ]);
  catSheet['!cols'] = [{ wch: 40 }, { wch: 40 }];
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, products, 'Products');
  XLSX.utils.book_append_sheet(book, instructions, 'Instructions');
  XLSX.utils.book_append_sheet(book, catSheet, 'Categories');
  XLSX.writeFile(book, 'kuberstones-bulk-listing.xlsx');
}

/**
 * Reads the first sheet (or the one named "Products"). The header row is the first row that has a name
 * column, so a title line above the headers is fine. Returns { rows, headerRow } for the import API.
 */
export async function readSheet(file) {
  const XLSX = await import('xlsx');
  const book = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const sheetName = book.SheetNames.find((n) => /product/i.test(n)) || book.SheetNames[0];
  // blankrows: true keeps every line, so each row can carry its real Excel row number (__row).
  const grid = XLSX.utils.sheet_to_json(book.Sheets[sheetName], { header: 1, defval: '', blankrows: true });
  const isName = (cell) => /^(product\s*name|name|product|title|item\s*name)$/i.test(String(cell).trim());
  const headerIndex = grid.findIndex((r) => r.some(isName));
  if (headerIndex < 0) throw new Error('Could not find a "Product Name" column. Download the Excel template to see the expected columns.');
  const headers = grid[headerIndex].map((h) => String(h).trim());
  const rows = grid
    .slice(headerIndex + 1)
    .map((r, i) => ({ ...Object.fromEntries(headers.map((h, c) => [h, r[c] ?? '']).filter(([h]) => h)), __row: headerIndex + 2 + i }))
    .filter((r) => Object.entries(r).some(([k, v]) => k !== '__row' && String(v).trim() !== ''))
    .filter((r) => !Object.values(r).some((v) => /\(example\s*[–-]\s*delete this row\)/i.test(String(v))));
  if (!rows.length) throw new Error('That sheet has no product rows yet.');
  if (rows.length > 500) throw new Error(`That sheet has ${rows.length} rows. Upload at most 500 at a time.`);
  // sheet row numbers are 1-based; the API adds the data offset
  return { rows, headerRow: headerIndex + 1 };
}

/** Results of an upload: counts, then every row that was skipped with the reason. */
export function ImportResult({ result, onClose }) {
  if (!result) return null;
  const { created = 0, updated = 0, failed = [], failedCount = 0, results = [], fileName } = result;
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Bulk listing result"
      description={fileName}
      footer={<Button variant="primary" onClick={onClose}>Done</Button>}
    >
      <div className="space-y-4 text-sm">
        <div className="flex flex-wrap gap-2">
          <Badge tone="success">{created} added</Badge>
          <Badge tone="info">{updated} updated</Badge>
          <Badge tone={failedCount ? 'danger' : 'neutral'}>{failedCount} skipped</Badge>
        </div>
        {failedCount > 0 && (
          <div>
            <p className="mb-2 text-ivory">Fix these rows in your sheet and upload it again (rows already saved are updated, not duplicated):</p>
            <ul className="max-h-72 space-y-1 overflow-auto rounded-lg border border-white/10 p-3">
              {failed.map((f, i) => (
                <li key={i} className="text-lilac">
                  <span className="text-rose-300">Row {f.row}</span>
                  {f.name ? <span className="text-ivory"> · {f.name}</span> : null} — {f.message}
                </li>
              ))}
            </ul>
            {failedCount > failed.length && <p className="mt-1 text-xs text-lilac">…and {failedCount - failed.length} more.</p>}
          </div>
        )}
        {results.length > 0 && (
          <div>
            <p className="mb-2 text-ivory">Saved:</p>
            <ul className="max-h-56 space-y-1 overflow-auto rounded-lg border border-white/10 p-3">
              {results.map((r) => (
                <li key={`${r.row}-${r.id}`} className="text-lilac">
                  Row {r.row} · {r.action === 'created' ? 'added' : 'updated'} ·{' '}
                  <Link to={`/admin/products/${r.id}`} className="text-gold hover:underline" onClick={onClose}>
                    {r.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Modal>
  );
}

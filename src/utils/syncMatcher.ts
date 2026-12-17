import type { AssetRole, OrderRecord } from '../types/order';

/**
 * Pure helpers for matching files in a local folder to orders by No. Resi / No. Pesanan.
 * No DOM or IndexedDB access here so everything can be unit-tested with node:test.
 */

export const ROLE_FOLDERS: Record<AssetRole, string> = {
  resi: 'Resi',
  desain: 'Desain',
  mockup: 'Mockup',
};

const IMAGE_EXT = ['png', 'jpg', 'jpeg', 'webp', 'svg'];

/** Uppercase and strip everything except letters/digits: "SPXID-0655 5344638c" -> "SPXID06555344638C". */
export function normalizeCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function splitPath(path: string): { dirs: string[]; stem: string; ext: string } {
  const parts = path.replace(/\\/g, '/').split('/').filter(Boolean);
  const base = parts.pop() || '';
  const dot = base.lastIndexOf('.');
  const stem = dot > 0 ? base.slice(0, dot) : base;
  const ext = dot > 0 ? base.slice(dot + 1).toLowerCase() : '';
  return { dirs: parts, stem, ext };
}

/**
 * Removes the suffixes browsers/OS add when the same file is saved twice:
 * "X (1)", "X - Copy", "X - Salinan", "X_copy2".
 */
export function stripCopySuffix(stem: string): string {
  let out = stem.trim();
  let prev = '';
  while (out !== prev) {
    prev = out;
    out = out
      .replace(/\s*\(\d+\)\s*$/, '')
      .replace(/[\s_-]*(copy|salinan|duplicate)(\s*\d*)?\s*$/i, '')
      .trim();
  }
  return out;
}

const RESI_PATTERN = /(SPXID[A-Z0-9]{8,}|JP\d{8,}|JX\d{8,}|JT\d{8,}|CM\d{8,}|TKP[A-Z0-9]{6,})/;
const ORDER_PATTERN = /(2[4-9](?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])[A-Z0-9]{6,10})/;

export interface PathTokens {
  noResi?: string;
  noPesanan?: string;
}

/** Finds a courier tracking number and/or Shopee order number inside a (normalized) file name. */
export function extractCodes(text: string): PathTokens {
  const norm = normalizeCode(text);
  return {
    noResi: norm.match(RESI_PATTERN)?.[1],
    noPesanan: norm.match(ORDER_PATTERN)?.[1],
  };
}

/** True when the name, after cleaning, is only an order/tracking code (e.g. "2612163CG17MSM.png"). */
export function isBareCodeName(stem: string): boolean {
  const cleaned = stripCopySuffix(stem);
  const codes = extractCodes(cleaned);
  const norm = normalizeCode(cleaned);
  return norm.length >= 8 && (norm === codes.noResi || norm === codes.noPesanan);
}

const FOLDER_ROLE_HINTS: Array<[AssetRole, RegExp]> = [
  ['mockup', /^(mockup|mock[-_ ]?up|preview)s?$/i],
  ['desain', /^(desain|design|artwork|sablon|dtf|sublim)s?$/i],
  ['resi', /^(resi|label|waybill|awb)s?$/i],
];

/**
 * Decides whether a file is a resi, desain or mockup.
 * Priority: file-name keywords, then parent folder name, then "image named only by its code" => desain, PDF => resi.
 */
export function inferAssetRole(path: string): AssetRole | null {
  const { dirs, stem, ext } = splitPath(path);
  const isImage = IMAGE_EXT.includes(ext);
  const isPdf = ext === 'pdf';
  if (!isImage && !isPdf) return null;

  const lowerStem = stem.toLowerCase();
  if (/(mockup|mock[-_ ]?up|preview[-_ ]?tas|tote[-_ ]?preview)/.test(lowerStem)) return 'mockup';
  if (/(desain|design|artwork|sablon|dtf|sublim|print[-_ ]?file)/.test(lowerStem)) return 'desain';
  if (/(resi|label|waybill|awb)/.test(lowerStem)) return 'resi';

  for (let i = dirs.length - 1; i >= 0; i--) {
    for (const [role, re] of FOLDER_ROLE_HINTS) {
      if (re.test(dirs[i])) return role;
    }
  }

  if (isPdf) return 'resi';
  if (isImage && isBareCodeName(stem)) return 'desain';
  return null;
}

export type OrderKeyFields = Pick<OrderRecord, 'noPesanan' | 'noResi'>;

function validKnownCode(code: string): boolean {
  return normalizeCode(code).length >= 8;
}

/**
 * Finds an existing order whose No. Pesanan or No. Resi appears in the file name or any parent folder name.
 * Works for any courier format as long as the order already exists in the app.
 */
export function findOrderForPath<T extends OrderKeyFields>(
  orders: Iterable<T>,
  path: string
): T | undefined {
  const { dirs, stem } = splitPath(path);
  const haystacks = [normalizeCode(stripCopySuffix(stem)), ...dirs.map((d) => normalizeCode(d))];
  let best: { order: T; len: number } | undefined;
  for (const order of orders) {
    for (const code of [order.noPesanan, order.noResi]) {
      if (!code || !validKnownCode(code)) continue;
      const norm = normalizeCode(code);
      if (haystacks.some((h) => h.includes(norm))) {
        if (!best || norm.length > best.len) best = { order, len: norm.length };
      }
    }
  }
  return best?.order;
}

/** Canonical file name (without extension) for an order: its No. Pesanan, else its No. Resi. */
export function canonicalBaseName(order: OrderKeyFields & { id: string }): string {
  const raw = order.noPesanan || order.noResi || order.id;
  return raw.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64) || 'pesanan';
}

export function canonicalRelativePath(
  order: OrderKeyFields & { id: string },
  role: AssetRole,
  ext: string
): string {
  return `${ROLE_FOLDERS[role]}/${canonicalBaseName(order)}.${ext.toLowerCase()}`;
}

function sameCode(a?: string, b?: string): boolean {
  return Boolean(a && b && normalizeCode(a) === normalizeCode(b));
}

/**
 * Merges orders that share a No. Pesanan or No. Resi (transitively) into one record.
 * The oldest record wins; blank fields and missing files are filled from the others.
 */
export function dedupeOrders(orders: OrderRecord[]): {
  orders: OrderRecord[];
  removedIds: string[];
  idRemap: Map<string, string>;
} {
  const sorted = [...orders].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const kept: OrderRecord[] = [];
  const removedIds: string[] = [];
  const idRemap = new Map<string, string>();

  for (const order of sorted) {
    const twin = kept.find(
      (k) => sameCode(k.noPesanan, order.noPesanan) || sameCode(k.noResi, order.noResi)
    );
    if (!twin) {
      kept.push({ ...order });
      continue;
    }
    twin.noPesanan = twin.noPesanan || order.noPesanan;
    twin.noResi = twin.noResi || order.noResi;
    if (twin.penerima === 'Pelanggan Shopee' && order.penerima !== 'Pelanggan Shopee') twin.penerima = order.penerima;
    twin.batasKirim = twin.batasKirim || order.batasKirim;
    twin.batasKirimIso = twin.batasKirimIso || order.batasKirimIso;
    twin.berat = twin.berat || order.berat;
    twin.variasi = twin.variasi || order.variasi;
    twin.resiFile = twin.resiFile || order.resiFile;
    twin.desainFile = twin.desainFile || order.desainFile;
    twin.mockupFile = twin.mockupFile || order.mockupFile;
    twin.printedResi = twin.printedResi || order.printedResi;
    twin.printedDesain = twin.printedDesain || order.printedDesain;
    twin.printedMockup = twin.printedMockup || order.printedMockup;
    if (order.catatan && !twin.catatan.includes(order.catatan)) {
      twin.catatan = twin.catatan ? `${twin.catatan}\n${order.catatan}` : order.catatan;
    }
    removedIds.push(order.id);
    idRemap.set(order.id, twin.id);
  }

  return { orders: kept, removedIds, idRemap };
}

export interface SyncCandidate {
  orderId: string;
  role: AssetRole;
  relativePath: string;
  lastModified: number;
  size: number;
  /** True if this is the file already linked to the order (nothing changed on disk). */
  unchanged: boolean;
  /** True if the path equals the canonical location Role/<No>.<ext>. */
  canonical: boolean;
}

/**
 * For each (order, role) keeps exactly one file: the newest one; ties prefer the canonical path,
 * then the file already linked. Everything else is reported as a duplicate.
 */
export function pickWinners<T extends SyncCandidate>(
  candidates: T[]
): { winners: T[]; duplicates: T[] } {
  const groups = new Map<string, T[]>();
  for (const c of candidates) {
    const key = `${c.orderId}|${c.role}`;
    const list = groups.get(key);
    if (list) list.push(c);
    else groups.set(key, [c]);
  }
  const winners: T[] = [];
  const duplicates: T[] = [];
  for (const list of groups.values()) {
    const ordered = [...list].sort(
      (a, b) =>
        b.lastModified - a.lastModified ||
        Number(b.canonical) - Number(a.canonical) ||
        Number(b.unchanged) - Number(a.unchanged) ||
        a.relativePath.localeCompare(b.relativePath)
    );
    winners.push(ordered[0]);
    duplicates.push(...ordered.slice(1));
  }
  return { winners, duplicates };
}

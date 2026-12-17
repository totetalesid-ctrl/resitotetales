import type { AssetRole, FolderSyncSummary, OrderRecord, StoredFileRef } from '../types/order';
import type { ParsedShopeeResi } from '../utils/shopeeParser';
import {
  canonicalRelativePath,
  dedupeOrders,
  extractCodes,
  findOrderForPath,
  inferAssetRole,
  normalizeCode,
  pickWinners,
  splitPath,
  stripCopySuffix,
  type SyncCandidate,
} from '../utils/syncMatcher';
import { blobToDataUrl, extractAndRenderPdf } from './pdfService';
import {
  deleteFileBlob,
  deleteOrderById,
  getFileBlob,
  getMetaValue,
  saveFileBlob,
  saveOrdersBulk,
  setMetaValue,
} from './indexedDbService';

const INDEX_FILENAME = 'orders-index.json';
const ROLES: AssetRole[] = ['resi', 'desain', 'mockup'];
const IGNORED_META_KEY = 'ignored_sync_files';

const ignoreKey = (relativePath: string, lastModifiedIso: string) => `${relativePath}|${lastModifiedIso}`;

/**
 * When the user deletes a file/order inside the app, remember the disk file (path + modified time)
 * so the next sync does not bring it straight back. Editing the file on disk makes it count again.
 */
export async function rememberIgnoredFiles(refs: Array<StoredFileRef | undefined>): Promise<void> {
  const keys = refs
    .filter((r): r is StoredFileRef => Boolean(r?.relativePath && r.updatedAt))
    .map((r) => ignoreKey(r.relativePath!, r.updatedAt));
  if (keys.length === 0) return;
  const current = (await getMetaValue<string[]>(IGNORED_META_KEY)) || [];
  await setMetaValue(IGNORED_META_KEY, Array.from(new Set([...current, ...keys])).slice(-2000));
}

type DirectoryHandleWithPerm = FileSystemDirectoryHandle & {
  queryPermission?: (desc: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (desc: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
  entries?: () => AsyncIterableIterator<[string, FileSystemHandle]>;
};

export function isFileSystemAccessSupported(): boolean {
  return typeof window !== 'undefined' && typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';
}

export async function pickLocalDirectory(): Promise<FileSystemDirectoryHandle> {
  const picker = (window as unknown as { showDirectoryPicker: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker;
  return picker({ mode: 'readwrite' });
}

/** Checks permission without showing a prompt (safe to call on page load / window focus). */
export async function hasDirectoryPermission(
  handle: FileSystemDirectoryHandle,
  mode: 'read' | 'readwrite' = 'readwrite'
): Promise<boolean> {
  const h = handle as DirectoryHandleWithPerm;
  if (!h.queryPermission) return false;
  try {
    return (await h.queryPermission({ mode })) === 'granted';
  } catch {
    return false;
  }
}

/** Checks permission and asks the user if needed (must run from a click). */
export async function ensureDirectoryPermission(
  handle: FileSystemDirectoryHandle,
  mode: 'read' | 'readwrite' = 'readwrite'
): Promise<boolean> {
  if (await hasDirectoryPermission(handle, mode)) return true;
  const h = handle as DirectoryHandleWithPerm;
  if (h.requestPermission) {
    const status = await h.requestPermission({ mode });
    return status === 'granted';
  }
  return !h.queryPermission;
}

function fileExtension(ref: StoredFileRef): string {
  const fromName = ref.name.includes('.') ? ref.name.split('.').pop()!.toLowerCase() : '';
  if (fromName) return fromName;
  if (ref.mimeType === 'application/pdf') return 'pdf';
  if (ref.mimeType === 'image/jpeg') return 'jpg';
  if (ref.mimeType === 'image/webp') return 'webp';
  return 'png';
}

async function getFileByPath(
  root: FileSystemDirectoryHandle,
  relativePath: string
): Promise<File | null> {
  try {
    const parts = relativePath.split('/').filter(Boolean);
    const name = parts.pop();
    if (!name) return null;
    let dir = root;
    for (const part of parts) dir = await dir.getDirectoryHandle(part);
    return await (await dir.getFileHandle(name)).getFile();
  } catch {
    return null;
  }
}

async function writeFileByPath(
  root: FileSystemDirectoryHandle,
  relativePath: string,
  blob: Blob
): Promise<void> {
  const parts = relativePath.split('/').filter(Boolean);
  const name = parts.pop()!;
  let dir = root;
  for (const part of parts) dir = await dir.getDirectoryHandle(part, { create: true });
  const handle = await dir.getFileHandle(name, { create: true });
  const writable = await handle.createWritable();
  await writable.write(blob);
  await writable.close();
}

interface MirrorResult {
  ref: StoredFileRef;
  written: boolean;
}

/**
 * Makes sure one asset exists in the local folder as Role/<NoPesanan>.<ext> without ever creating a second copy:
 * - a file already linked to the order is updated in place (only when the app changed it),
 * - an identical or newer file already at the target path is linked, not overwritten.
 */
async function mirrorAssetToFolder(
  root: FileSystemDirectoryHandle,
  order: OrderRecord,
  role: AssetRole,
  ref: StoredFileRef
): Promise<MirrorResult> {
  const ext = fileExtension(ref);
  let rel = ref.relativePath;
  if (rel && splitPath(rel).ext !== ext) rel = undefined; // format changed (e.g. png -> jpg): use canonical name
  const target = rel || canonicalRelativePath(order, role, ext);

  const existing = await getFileByPath(root, target);
  if (existing && !ref.pendingWrite) {
    // Something is already there under this order's name: link it, never write a second copy.
    return { ref: { ...ref, relativePath: target }, written: false };
  }

  const rec = await getFileBlob(ref.id);
  if (!rec) return { ref, written: false };
  await writeFileByPath(root, target, rec.blob);
  return { ref: { ...ref, relativePath: target, pendingWrite: false }, written: true };
}

async function mirrorOrder(
  root: FileSystemDirectoryHandle,
  order: OrderRecord,
  onlyPending: boolean
): Promise<{ order: OrderRecord; written: number }> {
  const next: OrderRecord = { ...order };
  let written = 0;
  for (const role of ROLES) {
    const key = `${role}File` as 'resiFile' | 'desainFile' | 'mockupFile';
    const ref = order[key];
    if (!ref) continue;
    if (onlyPending && !ref.pendingWrite) continue;
    const res = await mirrorAssetToFolder(root, order, role, ref);
    next[key] = res.ref;
    if (res.written) written++;
  }
  return { order: next, written };
}

/**
 * Writes an order's files into the connected folder (Resi/, Desain/, Mockup/ named by No. Pesanan)
 * and refreshes orders-index.json. Returns the order with updated relativePath values - persist it.
 */
export async function exportOrderToLocalFolder(
  rootHandle: FileSystemDirectoryHandle,
  order: OrderRecord,
  allOrders: OrderRecord[]
): Promise<OrderRecord> {
  const granted = await ensureDirectoryPermission(rootHandle, 'readwrite');
  if (!granted) return order;
  const { order: updated } = await mirrorOrder(rootHandle, order, false);
  await writeOrdersIndexFile(
    rootHandle,
    allOrders.map((o) => (o.id === updated.id ? updated : o))
  );
  return updated;
}

/** Writes every order's files to the folder (skips files already there). Returns updated orders. */
export async function exportAllToLocalFolder(
  rootHandle: FileSystemDirectoryHandle,
  orders: OrderRecord[]
): Promise<{ orders: OrderRecord[]; written: number }> {
  const granted = await ensureDirectoryPermission(rootHandle, 'readwrite');
  if (!granted) throw new Error('Izin akses folder lokal ditolak oleh browser.');
  const out: OrderRecord[] = [];
  let written = 0;
  for (const o of orders) {
    const res = await mirrorOrder(rootHandle, o, false);
    out.push(res.order);
    written += res.written;
  }
  await saveOrdersBulk(out);
  await writeOrdersIndexFile(rootHandle, out);
  return { orders: out, written };
}

export async function writeOrdersIndexFile(
  rootHandle: FileSystemDirectoryHandle,
  orders: OrderRecord[]
): Promise<void> {
  const granted = await ensureDirectoryPermission(rootHandle, 'readwrite');
  if (!granted) return;
  const slim = (ref?: StoredFileRef) =>
    ref ? { id: ref.id, name: ref.name, mimeType: ref.mimeType, size: ref.size, updatedAt: ref.updatedAt, relativePath: ref.relativePath } : undefined;
  const cleanOrders = orders.map((o) => ({
    ...o,
    resiFile: slim(o.resiFile),
    desainFile: slim(o.desainFile),
    mockupFile: slim(o.mockupFile),
  }));
  const indexHandle = await rootHandle.getFileHandle(INDEX_FILENAME, { create: true });
  const writable = await indexHandle.createWritable();
  await writable.write(JSON.stringify({ version: 2, updatedAt: new Date().toISOString(), orders: cleanOrders }, null, 2));
  await writable.close();
}

interface ScannedFileEntry {
  file: File;
  relativePath: string;
}

async function collectFilesRecursively(
  dirHandle: FileSystemDirectoryHandle,
  prefix = ''
): Promise<ScannedFileEntry[]> {
  const results: ScannedFileEntry[] = [];
  const dir = dirHandle as DirectoryHandleWithPerm;
  if (!dir.entries) return results;

  for await (const [name, handle] of dir.entries()) {
    const rel = prefix ? `${prefix}/${name}` : name;
    if (handle.kind === 'file') {
      const file = await (handle as FileSystemFileHandle).getFile();
      results.push({ file, relativePath: rel });
    } else if (handle.kind === 'directory') {
      results.push(...(await collectFilesRecursively(handle as FileSystemDirectoryHandle, rel)));
    }
  }
  return results;
}

type Candidate = SyncCandidate & {
  file?: File;
  /** Existing ref for unchanged files */
  ref?: StoredFileRef;
  parsed?: ParsedShopeeResi;
  previewDataUrl?: string;
};

function refOf(order: OrderRecord, role: AssetRole): StoredFileRef | undefined {
  return role === 'resi' ? order.resiFile : role === 'desain' ? order.desainFile : order.mockupFile;
}

function setRef(order: OrderRecord, role: AssetRole, ref: StoredFileRef): void {
  if (role === 'resi') order.resiFile = ref;
  else if (role === 'desain') order.desainFile = ref;
  else order.mockupFile = ref;
}

function blankOrder(
  codes: { noPesanan?: string; noResi?: string },
  parsed: ParsedShopeeResi | undefined,
  file: File,
  relativePath: string,
  note: string
): OrderRecord {
  const now = new Date().toISOString();
  return {
    id: `ord_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    noPesanan: codes.noPesanan || '',
    noResi: codes.noResi || '',
    penerima: parsed?.penerima || 'Pelanggan Shopee',
    pengirim: parsed?.pengirim || 'Totetales',
    kurir: parsed?.kurir || 'SPX Express',
    produk: parsed?.produk || 'Custom Totebag',
    variasi: parsed?.variasi || '',
    qty: parsed?.qty || 1,
    berat: parsed?.berat || '',
    batasKirim: parsed?.batasKirim || '',
    batasKirimIso: parsed?.batasKirimIso || '',
    createdAt: new Date(file.lastModified || Date.now()).toISOString(),
    updatedAt: now,
    printedResi: false,
    printedDesain: false,
    printedMockup: false,
    catatan: `${note} (${relativePath})`,
  };
}

function findByCodes(
  orders: Iterable<OrderRecord>,
  noPesanan?: string,
  noResi?: string
): OrderRecord | undefined {
  const p = noPesanan ? normalizeCode(noPesanan) : '';
  const r = noResi ? normalizeCode(noResi) : '';
  for (const o of orders) {
    if (p && o.noPesanan && normalizeCode(o.noPesanan) === p) return o;
    if (r && o.noResi && normalizeCode(o.noResi) === r) return o;
  }
  return undefined;
}

function listFileIds(orders: OrderRecord[]): Set<string> {
  const ids = new Set<string>();
  for (const o of orders) for (const role of ROLES) {
    const ref = refOf(o, role);
    if (ref) ids.add(ref.id);
  }
  return ids;
}

/**
 * Shared ingestion for FileSystemDirectoryHandle and the <input webkitdirectory> fallback.
 *
 * Rules:
 *  - A file belongs to the order whose No. Resi / No. Pesanan appears in its name (or parent folder, or inside the PDF).
 *  - Role comes from the name/folder: Resi/, Desain/, Mockup/ or keywords; a PDF is a resi, an image named only by its code is a desain.
 *  - One file per order per role. Extra copies ("X (1).png", old versions) are ignored, newest wins.
 *  - Orders that share a code are merged, so there are no duplicate orders either.
 */
async function ingestScannedFiles(
  entries: ScannedFileEntry[],
  folderName: string,
  existingOrders: OrderRecord[],
  mode: FolderSyncSummary['mode'],
  indexJsonText?: string
): Promise<{ orders: OrderRecord[]; summary: FolderSyncSummary }> {
  const notes: string[] = [];
  const beforeIds = new Set(existingOrders.map((o) => o.id));
  const beforeFileIds = listFileIds(existingOrders);

  const pre = dedupeOrders(existingOrders);
  let mergedOrders = pre.removedIds.length;
  let orderMap = new Map(pre.orders.map((o) => [o.id, { ...o }]));
  const removedIds = new Set(pre.removedIds);

  let importedOrders = 0;
  let matchedAssets = 0;
  let unchangedFiles = 0;
  let unmatchedFiles = 0;
  const unmatchedNames: string[] = [];
  const touched = new Set<string>();

  // 1. orders-index.json supplies customer data only; files always come from the real files on disk.
  if (indexJsonText) {
    try {
      const parsed = JSON.parse(indexJsonText) as { orders?: OrderRecord[] };
      if (Array.isArray(parsed.orders)) {
        for (const idx of parsed.orders) {
          if (!idx.noPesanan && !idx.noResi) continue;
          if (findByCodes(orderMap.values(), idx.noPesanan, idx.noResi)) continue;
          if (orderMap.has(idx.id)) continue;
          orderMap.set(idx.id, { ...idx, resiFile: undefined, desainFile: undefined, mockupFile: undefined });
          importedOrders++;
        }
        notes.push(`Membaca ${parsed.orders.length} catatan dari ${INDEX_FILENAME}.`);
      }
    } catch {
      notes.push(`File ${INDEX_FILENAME} tidak valid, dilewati.`);
    }
  }

  // 2. Resolve every file to (order, role)
  const refByPath = new Map<string, { orderId: string; role: AssetRole; ref: StoredFileRef }>();
  for (const o of orderMap.values()) for (const role of ROLES) {
    const ref = refOf(o, role);
    if (ref?.relativePath) refByPath.set(ref.relativePath, { orderId: o.id, role, ref });
  }

  const ignored = new Set((await getMetaValue<string[]>(IGNORED_META_KEY)) || []);
  const scanned = entries.filter(
    (e) =>
      e.relativePath !== INDEX_FILENAME &&
      !e.relativePath.endsWith(`/${INDEX_FILENAME}`) &&
      !ignored.has(ignoreKey(e.relativePath, new Date(e.file.lastModified || 0).toISOString()))
  );
  const scannedPaths = new Set(scanned.map((e) => e.relativePath));

  const withRole = scanned.map((entry) => {
    let role = inferAssetRole(entry.relativePath);
    if (!role) {
      const ext = splitPath(entry.relativePath).ext;
      const isAsset = ['png', 'jpg', 'jpeg', 'webp', 'svg', 'pdf'].includes(ext);
      if (isAsset && findOrderForPath(orderMap.values(), entry.relativePath)) role = 'desain';
      else if (isAsset) {
        unmatchedFiles++;
        if (unmatchedNames.length < 5) unmatchedNames.push(entry.relativePath);
      }
    }
    return { entry, role };
  });
  // resi first so orders exist before design/mockup files look for them
  const classified = withRole
    .filter((x): x is { entry: ScannedFileEntry; role: AssetRole } => x.role !== null)
    .sort((a, b) => Number(b.role === 'resi') - Number(a.role === 'resi'));

  let candidates: Candidate[] = [];

  for (const { entry, role } of classified) {
    const { file, relativePath } = entry;
    const lastModified = file.lastModified || Date.now();
    const known = refByPath.get(relativePath);

    if (
      known &&
      known.role === role &&
      (known.ref.pendingWrite ||
        (known.ref.size === file.size && known.ref.updatedAt === new Date(lastModified).toISOString()))
    ) {
      const order = orderMap.get(known.orderId);
      candidates.push({
        orderId: known.orderId,
        role,
        relativePath,
        lastModified,
        size: file.size,
        unchanged: true,
        canonical: order ? canonicalRelativePath(order, role, splitPath(relativePath).ext) === relativePath : false,
        ref: known.ref,
      });
      unchangedFiles++;
      continue;
    }

    const { dirs, stem, ext } = splitPath(relativePath);
    let parsedResi: Awaited<ReturnType<typeof extractAndRenderPdf>> | null = null;
    if (role === 'resi' && ext === 'pdf') {
      try {
        parsedResi = await extractAndRenderPdf(await file.arrayBuffer());
      } catch {
        notes.push(`Gagal membaca teks PDF: ${file.name}`);
      }
    }
    const parsed = parsedResi ? parsedResi.parsed : undefined;

    const cleanStem = stripCopySuffix(stem);
    const nameCodes = extractCodes(cleanStem);
    const folderCodes = nameCodes.noPesanan || nameCodes.noResi ? {} : extractCodes(dirs.join(' '));
    const codes = {
      noPesanan: parsed?.noPesanan || nameCodes.noPesanan || folderCodes.noPesanan,
      noResi: parsed?.noResi || nameCodes.noResi || folderCodes.noResi,
    };

    let target =
      findByCodes(orderMap.values(), codes.noPesanan, codes.noResi) ||
      findOrderForPath(orderMap.values(), relativePath);

    if (!target) {
      if (role === 'resi' || codes.noPesanan || codes.noResi) {
        const fallbackCode = normalizeCode(cleanStem).slice(0, 24);
        const base = blankOrder(
          role === 'resi' && !codes.noPesanan && !codes.noResi ? { noResi: fallbackCode } : codes,
          parsed,
          file,
          relativePath,
          role === 'resi' ? 'Diimpor dari folder lokal' : 'Desain/mockup masuk lebih dulu, menunggu resi'
        );
        orderMap.set(base.id, base);
        target = base;
        importedOrders++;
      } else {
        unmatchedFiles++;
        if (unmatchedNames.length < 5) unmatchedNames.push(relativePath);
        continue;
      }
    } else if (role === 'resi') {
      // A resi PDF can complete missing identifiers of an order that started from a design file.
      if (!target.noPesanan && codes.noPesanan) target.noPesanan = codes.noPesanan;
      if (!target.noResi && codes.noResi) target.noResi = codes.noResi;
      if (parsed && target.penerima === 'Pelanggan Shopee' && parsed.penerima) target.penerima = parsed.penerima;
      if (parsed && !target.batasKirim && parsed.batasKirim) {
        target.batasKirim = parsed.batasKirim;
        target.batasKirimIso = parsed.batasKirimIso;
      }
    }

    const previewDataUrl =
      parsedResi?.previewDataUrl || (file.type.startsWith('image/') ? await blobToDataUrl(file) : undefined);

    candidates.push({
      orderId: target.id,
      role,
      relativePath,
      lastModified,
      size: file.size,
      unchanged: false,
      canonical: canonicalRelativePath(target, role, ext) === relativePath,
      file,
      parsed,
      previewDataUrl,
    });
  }

  // 3. Merge orders that now share a code (e.g. design-only order + its resi)
  const post = dedupeOrders(Array.from(orderMap.values()));
  if (post.removedIds.length > 0) {
    mergedOrders += post.removedIds.length;
    for (const id of post.removedIds) removedIds.add(id);
    candidates = candidates.map((c) => ({ ...c, orderId: post.idRemap.get(c.orderId) ?? c.orderId }));
  }
  orderMap = new Map(post.orders.map((o) => [o.id, o]));

  // 4. Exactly one file per order+role
  const { winners, duplicates } = pickWinners(candidates);

  for (const win of winners) {
    const order = orderMap.get(win.orderId);
    if (!order) continue;
    if (win.unchanged && win.ref) {
      setRef(order, win.role, win.ref);
      continue;
    }
    if (!win.file) continue;
    const mime = win.file.type || (win.file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/png');
    const fileId = `file_${order.id}_${win.role}`;
    await saveFileBlob({ id: fileId, blob: win.file, name: win.file.name, mimeType: mime });
    setRef(order, win.role, {
      id: fileId,
      name: win.file.name,
      mimeType: mime,
      size: win.file.size,
      updatedAt: new Date(win.lastModified).toISOString(),
      relativePath: win.relativePath,
      previewDataUrl: win.previewDataUrl,
    });
    order.updatedAt = new Date().toISOString();
    touched.add(order.id);
    matchedAssets++;
  }

  if (duplicates.length > 0) {
    const names = duplicates.slice(0, 4).map((d) => d.relativePath).join(', ');
    notes.push(
      `${duplicates.length} file ganda diabaikan (yang terbaru dipakai): ${names}${duplicates.length > 4 ? ', ...' : ''}. Hapus salinan lama dari folder agar rapi.`
    );
  }
  if (unmatchedNames.length > 0) {
    notes.push(
      `${unmatchedFiles} file tidak cocok dengan pesanan mana pun (namai file dengan No. Resi / No. Pesanan): ${unmatchedNames.join(', ')}${unmatchedFiles > unmatchedNames.length ? ', ...' : ''}.`
    );
  }
  if (mergedOrders > 0) notes.push(`${mergedOrders} data pesanan ganda digabung menjadi satu.`);

  let missingOnDisk = 0;
  for (const o of orderMap.values()) for (const role of ROLES) {
    const ref = refOf(o, role);
    if (ref?.relativePath && !scannedPaths.has(ref.relativePath)) missingOnDisk++;
  }
  if (missingOnDisk > 0 && scanned.length > 0) {
    notes.push(`${missingOnDisk} file tertaut tidak ditemukan lagi di folder (salinan di aplikasi tetap disimpan).`);
  }

  const finalOrders = Array.from(orderMap.values());

  // Persist: drop merged-away order rows and blobs nobody references any more
  for (const id of removedIds) if (beforeIds.has(id)) await deleteOrderById(id);
  const afterFileIds = listFileIds(finalOrders);
  for (const id of beforeFileIds) if (!afterFileIds.has(id)) await deleteFileBlob(id);
  await saveOrdersBulk(finalOrders);

  return {
    orders: finalOrders,
    summary: {
      folderName,
      syncedAt: new Date().toISOString(),
      scannedFiles: entries.length,
      importedOrders,
      updatedOrders: touched.size,
      matchedAssets,
      unchangedFiles,
      duplicatesSkipped: duplicates.length,
      unmatchedFiles,
      mergedOrders,
      writtenFiles: 0,
      mode,
      notes,
    },
  };
}

/**
 * Two-way sync with a connected folder:
 *  1. reads Resi/Desain/Mockup files and matches them to orders by No. Resi / No. Pesanan,
 *  2. writes files that were added or changed inside the app (pendingWrite) back to the same place.
 * Pass interactive=false for background syncs: it never shows a permission prompt.
 */
export async function syncFromDirectoryHandle(
  rootHandle: FileSystemDirectoryHandle,
  existingOrders: OrderRecord[],
  interactive = true
): Promise<{ orders: OrderRecord[]; summary: FolderSyncSummary }> {
  const granted = interactive
    ? await ensureDirectoryPermission(rootHandle, 'readwrite')
    : await hasDirectoryPermission(rootHandle, 'readwrite');
  if (!granted) {
    throw new Error('Izin akses folder lokal ditolak oleh browser.');
  }

  const entries = await collectFilesRecursively(rootHandle);
  const indexEntry = entries.find((e) => e.relativePath === INDEX_FILENAME);
  const indexText = indexEntry ? await indexEntry.file.text() : undefined;

  const result = await ingestScannedFiles(entries, rootHandle.name, existingOrders, 'fs_access', indexText);

  // Write back only what changed inside the app, then refresh the index
  let written = 0;
  const mirrored: OrderRecord[] = [];
  for (const o of result.orders) {
    const hasPending = ROLES.some((r) => refOf(o, r)?.pendingWrite);
    if (!hasPending) {
      mirrored.push(o);
      continue;
    }
    const res = await mirrorOrder(rootHandle, o, true);
    written += res.written;
    mirrored.push(res.order);
  }
  if (written > 0 || mirrored.some((o, i) => o !== result.orders[i])) await saveOrdersBulk(mirrored);
  await writeOrdersIndexFile(rootHandle, mirrored);

  result.summary.writtenFiles = written;
  return { orders: mirrored, summary: result.summary };
}

export async function syncFromFileList(
  fileList: FileList,
  existingOrders: OrderRecord[]
): Promise<{ orders: OrderRecord[]; summary: FolderSyncSummary }> {
  const raw = Array.from(fileList).map((file) => ({
    file,
    path: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name,
  }));
  const folderName = raw[0]?.path.includes('/') ? raw[0].path.split('/')[0] : 'Folder Terpilih';
  // webkitRelativePath starts with the chosen folder's name; drop it so paths match File System Access paths
  const entries: ScannedFileEntry[] = raw.map(({ file, path }) => ({
    file,
    relativePath: path.includes('/') ? path.split('/').slice(1).join('/') : path,
  }));
  const indexEntry = entries.find((e) => e.relativePath === INDEX_FILENAME);
  const indexText = indexEntry ? await indexEntry.file.text() : undefined;

  return ingestScannedFiles(entries, folderName, existingOrders, 'directory_input', indexText);
}

export type AssetRole = 'resi' | 'desain' | 'mockup';

export interface StoredFileRef {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  updatedAt: string;
  /** Relative path inside the user-selected local folder, if synced */
  relativePath?: string;
  /** Data URL or rendered preview image for fast canvas/A4/PDF thumbnails */
  previewDataUrl?: string;
  /** True when the app changed this file and it still has to be written to the synced local folder */
  pendingWrite?: boolean;
  /** Raw blob URL created at runtime (not persisted to JSON) */
  objectUrl?: string;
}

export interface OrderRecord {
  id: string;
  noPesanan: string;
  noResi: string;
  penerima: string;
  pengirim: string;
  kurir: string;
  produk: string;
  variasi: string;
  qty: number;
  berat: string;
  batasKirim: string; // Display DD-MM-YYYY or '-'
  batasKirimIso: string; // YYYY-MM-DD for deterministic sorting
  createdAt: string; // ISO string
  updatedAt: string; // ISO string
  printedResi: boolean;
  printedDesain: boolean;
  printedMockup: boolean;
  catatan: string;
  resiFile?: StoredFileRef;
  desainFile?: StoredFileRef;
  mockupFile?: StoredFileRef;
}

export type SortOption =
  | 'created_desc'
  | 'created_asc'
  | 'deadline_asc'
  | 'deadline_desc'
  | 'order_asc';

export type CompletenessFilter =
  | 'all'
  | 'complete'
  | 'missing_design'
  | 'missing_mockup'
  | 'unprinted'
  | 'printed';

export type ActiveTab = 'orders' | 'print_a4' | 'local_folder';

export interface FolderSyncSummary {
  folderName: string;
  syncedAt: string;
  scannedFiles: number;
  importedOrders: number;
  updatedOrders: number;
  matchedAssets: number;
  /** Files already linked and unchanged on disk (not re-read) */
  unchangedFiles: number;
  /** Extra copies of the same resi/desain/mockup for one order that were ignored (newest is used) */
  duplicatesSkipped: number;
  /** Files whose name/content matched no order */
  unmatchedFiles: number;
  /** Duplicate order records that were merged into one */
  mergedOrders: number;
  /** Files written to the local folder during this sync */
  writtenFiles: number;
  mode: 'fs_access' | 'directory_input' | 'indexeddb_only';
  notes: string[];
}

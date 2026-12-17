import type { CompletenessFilter, OrderRecord, SortOption } from '../types/order';

/** Judul pesanan: nama file PDF resi (tanpa .pdf); tanpa PDF resi, pakai nama penerima. */
export function getOrderTitle(order: OrderRecord): string {
  const file = order.resiFile?.name ?? '';
  const fromPdf = /\.pdf$/i.test(file) ? file.replace(/\.pdf$/i, '').trim() : '';
  return fromPdf || order.penerima || 'Pelanggan Shopee';
}

export interface OrderFilterOptions {
  searchQuery: string;
  sortBy: SortOption;
  completeness: CompletenessFilter;
  dateFrom?: string; // YYYY-MM-DD
  dateTo?: string; // YYYY-MM-DD
}

export function isOrderComplete(order: OrderRecord): boolean {
  return Boolean(order.resiFile && order.desainFile && order.mockupFile);
}

/**
 * Filters and sorts orders deterministically by search query, completeness, date range, and sort mode.
 */
export function filterAndSortOrders(
  orders: OrderRecord[],
  options: OrderFilterOptions
): OrderRecord[] {
  const query = options.searchQuery.trim().toLowerCase();

  const filtered = orders.filter((order) => {
    // 1. Search by No. Resi, No. Pesanan, Penerima, Produk, Variasi, Kurir
    if (query) {
      const haystack = [
        order.noResi,
        order.noPesanan,
        order.penerima,
        getOrderTitle(order),
        order.produk,
        order.variasi,
        order.kurir,
        order.catatan,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    // 2. Completeness / status filter
    switch (options.completeness) {
      case 'complete':
        if (!isOrderComplete(order)) return false;
        break;
      case 'missing_design':
        if (order.desainFile) return false;
        break;
      case 'missing_mockup':
        if (order.mockupFile) return false;
        break;
      case 'unprinted':
        if (order.printedResi) return false;
        break;
      case 'printed':
        if (!order.printedResi) return false;
        break;
      default:
        break;
    }

    // 3. Date range filter (against createdAt YYYY-MM-DD)
    const createdDay = order.createdAt.slice(0, 10);
    if (options.dateFrom && createdDay < options.dateFrom) return false;
    if (options.dateTo && createdDay > options.dateTo) return false;

    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    switch (options.sortBy) {
      case 'created_asc':
        return a.createdAt.localeCompare(b.createdAt);
      case 'created_desc':
        return b.createdAt.localeCompare(a.createdAt);
      case 'deadline_asc': {
        const da = a.batasKirimIso || '9999-12-31';
        const db = b.batasKirimIso || '9999-12-31';
        return da.localeCompare(db);
      }
      case 'deadline_desc': {
        const da = a.batasKirimIso || '0000-01-01';
        const db = b.batasKirimIso || '0000-01-01';
        return db.localeCompare(da);
      }
      case 'order_asc':
        return a.noPesanan.localeCompare(b.noPesanan);
      default:
        return 0;
    }
  });

  return sorted;
}

/**
 * Groups selected orders into pages of 4 for A4 2x2 shipping label printing.
 */
export function chunkOrdersForA4(orders: OrderRecord[], perPage = 4): OrderRecord[][] {
  if (orders.length === 0) return [];
  const pages: OrderRecord[][] = [];
  for (let i = 0; i < orders.length; i += perPage) {
    pages.push(orders.slice(i, i + perPage));
  }
  return pages;
}

export function formatShortDate(isoString: string): string {
  if (!isoString) return '-';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return isoString;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

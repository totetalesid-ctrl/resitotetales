import { Check, CheckSquare, FileText, Image as ImageIcon, Layers, Printer, Search, Square, Trash2, X } from 'lucide-react';
import type { CompletenessFilter, OrderRecord, SortOption } from '../types/order';
import { getOrderTitle, formatShortDate } from '../utils/orderHelpers';

interface OrderListProps {
  orders: OrderRecord[];
  totalCount: number;
  activeOrderId: string | null;
  selectedIds: Set<string>;
  searchQuery: string;
  sortBy: SortOption;
  completeness: CompletenessFilter;
  dateFrom: string;
  dateTo: string;
  onSearchChange: (q: string) => void;
  onSortChange: (s: SortOption) => void;
  onCompletenessChange: (c: CompletenessFilter) => void;
  onDateFromChange: (d: string) => void;
  onDateToChange: (d: string) => void;
  onSelectOrder: (id: string) => void;
  onToggleChecked: (id: string) => void;
  onSelectTopFour: () => void;
  onSelectAllFiltered: () => void;
  onClearSelection: () => void;
  onBulkPrintA4: () => void;
  onBulkMarkPrinted: () => void;
  onBulkDelete: () => void;
  onOpenAddModal: () => void;
}

export function OrderList({
  orders,
  totalCount,
  activeOrderId,
  selectedIds,
  searchQuery,
  sortBy,
  completeness,
  dateFrom,
  dateTo,
  onSearchChange,
  onSortChange,
  onCompletenessChange,
  onDateFromChange,
  onDateToChange,
  onSelectOrder,
  onToggleChecked,
  onSelectTopFour,
  onSelectAllFiltered,
  onClearSelection,
  onBulkPrintA4,
  onBulkMarkPrinted,
  onBulkDelete,
  onOpenAddModal,
}: OrderListProps) {
  const filterTabs: Array<{ id: CompletenessFilter; label: string }> = [
    { id: 'all', label: 'Semua' },
    { id: 'complete', label: 'Lengkap' },
    { id: 'missing_design', label: 'Belum Desain' },
    { id: 'missing_mockup', label: 'Belum Mockup' },
    { id: 'unprinted', label: 'Belum Print' },
    { id: 'printed', label: 'Sudah Print' },
  ];

  return (
    <section aria-label="Daftar Pesanan dan Resi" className="flex flex-col gap-4">
      {/* Search & Sort Controls */}
      <div className="flex flex-col gap-3 bg-[#F8F8FB] border border-zinc-200 rounded-2xl p-3.5">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <label htmlFor="order-search-input" className="sr-only">
              Cari nomor resi, nomor pesanan, atau nama penerima
            </label>
            <Search
              className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="order-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Cari atau scan No. Resi, No. Pesanan, Penerima..."
              className="w-full pl-10 pr-9 py-2.5 bg-white border border-zinc-200 rounded-xl text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-900 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Hapus pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-800 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="sort-orders-select" className="sr-only">
              Urutkan pesanan
            </label>
            <select
              id="sort-orders-select"
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as SortOption)}
              className="px-3 py-2.5 bg-white border border-zinc-200 rounded-xl text-sm font-medium text-zinc-800 focus:outline-none focus:border-zinc-900 cursor-pointer"
            >
              <option value="created_desc">Tanggal Terbaru</option>
              <option value="created_asc">Tanggal Terlama</option>
              <option value="deadline_asc">Batas Kirim Terdekat</option>
              <option value="deadline_desc">Batas Kirim Terjauh</option>
              <option value="order_asc">No. Pesanan A–Z</option>
            </select>
          </div>
        </div>

        {/* Segmented Completeness Filter & Date Range */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-zinc-200/60 rounded-xl" role="tablist" aria-label="Filter kelengkapan">
            {filterTabs.map((tab) => {
              const active = completeness === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onCompletenessChange(tab.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-white text-zinc-900 shadow-xs font-semibold'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 text-xs text-zinc-600">
            <label htmlFor="date-from" className="sr-only">Dari tanggal</label>
            <input
              id="date-from"
              type="date"
              value={dateFrom}
              onChange={(e) => onDateFromChange(e.target.value)}
              title="Dari tanggal dibuat"
              className="px-2 py-1.5 bg-white border border-zinc-200 rounded-lg text-xs text-zinc-700"
            />
            <span aria-hidden="true">–</span>
            <label htmlFor="date-to" className="sr-only">Sampai tanggal</label>
            <input
              id="date-to"
              type="date"
              value={dateTo}
              onChange={(e) => onDateToChange(e.target.value)}
              title="Sampai tanggal dibuat"
              className="px-2 py-1.5 bg-white border border-zinc-200 rounded-lg text-xs text-zinc-700"
            />
            {(dateFrom || dateTo) && (
              <button
                type="button"
                onClick={() => {
                  onDateFromChange('');
                  onDateToChange('');
                }}
                className="px-2 py-1 text-xs text-zinc-500 hover:text-zinc-900 underline"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Quick Selection & Bulk Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-600 tabular-nums">
          <span className="whitespace-nowrap">
            Menampilkan <strong className="text-zinc-900">{orders.length}</strong> dari {totalCount} pesanan
          </span>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={onSelectTopFour}
            className="font-medium text-zinc-800 hover:text-black underline underline-offset-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            Pilih 4 Teratas
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={onSelectAllFiltered}
            className="font-medium text-zinc-800 hover:text-black underline underline-offset-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            Pilih Semua
          </button>
        </div>

        {selectedIds.size > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-zinc-900 tabular-nums">
              {selectedIds.size} dipilih
            </span>
            <button
              type="button"
              onClick={onBulkPrintA4}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#7C6BF5] hover:bg-[#6a58e6] text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Gabung Print A4</span>
            </button>
            <button
              type="button"
              onClick={onBulkMarkPrinted}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tandai Print</span>
            </button>
            <button
              type="button"
              onClick={onBulkDelete}
              aria-label="Hapus pesanan terpilih"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-red-200 hover:bg-red-50 text-red-700 text-xs font-medium rounded-lg transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Hapus</span>
            </button>
            <button
              type="button"
              onClick={onClearSelection}
              className="text-xs text-zinc-500 hover:text-zinc-900 px-1.5 py-1 cursor-pointer"
            >
              Batal
            </button>
          </div>
        )}
      </div>

      {/* Order List Rows */}
      {orders.length === 0 ? (
        <div className="border border-dashed border-zinc-300 rounded-2xl p-10 text-center bg-zinc-50/70">
          <p className="font-display text-base font-semibold text-zinc-900">
            Tidak ada pesanan yang cocok
          </p>
          <p className="text-sm text-zinc-500 mt-1 max-w-md mx-auto">
            Coba ubah kata kunci pencarian, hapus filter tanggal, atau tambahkan pesanan baru dari file PDF resi Shopee Anda.
          </p>
          <button
            type="button"
            onClick={onOpenAddModal}
            className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-[#121316] text-white text-sm font-medium rounded-xl hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <span>Tambah Pesanan Baru</span>
          </button>
        </div>
      ) : (
        <ul className="flex flex-col gap-2.5" data-testid="order-list">
          {orders.map((order) => {
            const isCurrent = order.id === activeOrderId;
            const isChecked = selectedIds.has(order.id);
            return (
              <li
                key={order.id}
                className={`group relative rounded-2xl border transition-all overflow-hidden ${
                  isCurrent
                    ? 'border-[#121316] bg-white shadow-sm'
                    : 'border-zinc-200 bg-white hover:border-zinc-400'
                }`}
              >
                {/* Signature acid-lime corner accent on active row matching visual reference */}
                {isCurrent && (
                  <div
                    aria-hidden="true"
                    className="absolute right-0 top-0 w-24 h-24 bg-[#DCF442]/45 rounded-bl-[56px] pointer-events-none"
                  />
                )}

                <div className="relative flex items-start gap-3 p-4">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={isChecked}
                    aria-label={`Pilih pesanan ${order.noPesanan}`}
                    onClick={() => onToggleChecked(order.id)}
                    className="mt-0.5 p-1 text-zinc-400 hover:text-zinc-900 rounded cursor-pointer shrink-0"
                  >
                    {isChecked ? (
                      <CheckSquare className="w-5 h-5 text-[#6452E5]" />
                    ) : (
                      <Square className="w-5 h-5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectOrder(order.id)}
                    className="flex-1 text-left min-w-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#121316] rounded"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="flex flex-wrap items-baseline gap-2 min-w-0">
                        <span className="font-display font-bold text-sm text-zinc-900 truncate">
                          {getOrderTitle(order)}
                        </span>
                        <span className="text-zinc-300" aria-hidden="true">·</span>
                        <span className="font-mono-code text-xs font-medium text-zinc-700">
                          {order.noPesanan}
                        </span>
                      </div>

                      <span className="text-xs text-zinc-500 tabular-nums shrink-0">
                        Batas Kirim: <strong className="text-zinc-800">{order.batasKirim || '-'}</strong>
                      </span>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-600">
                      <span className="font-mono-code text-zinc-900 bg-zinc-100 px-1.5 py-0.5 rounded">
                        {order.noResi || 'Belum ada no. resi'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate max-w-[260px]">
                        {order.produk}
                        {order.variasi ? ` (${order.variasi})` : ''}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-zinc-900 tabular-nums">{order.qty} pcs</span>
                    </div>

                    {/* Clean unboxed metadata status line (zero pill sandwiches) */}
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      <span className={`inline-flex items-center gap-1 ${order.resiFile ? 'text-emerald-700 font-medium' : 'text-zinc-400'}`}>
                        <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Resi {order.resiFile ? '✓' : 'Kosong'}</span>
                      </span>
                      <span className="text-zinc-300" aria-hidden="true">·</span>
                      <span className={`inline-flex items-center gap-1 ${order.desainFile ? 'text-emerald-700 font-medium' : 'text-amber-700'}`}>
                        <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Desain {order.desainFile ? '✓' : 'Belum'}</span>
                      </span>
                      <span className="text-zinc-300" aria-hidden="true">·</span>
                      <span className={`inline-flex items-center gap-1 ${order.mockupFile ? 'text-emerald-700 font-medium' : 'text-amber-700'}`}>
                        <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Mockup {order.mockupFile ? '✓' : 'Belum'}</span>
                      </span>
                      <span className="text-zinc-300" aria-hidden="true">·</span>
                      <span className={`inline-flex items-center gap-1 ${order.printedResi ? 'text-zinc-700' : 'text-zinc-500'}`}>
                        {order.printedResi ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                            <span>Sudah Print</span>
                          </>
                        ) : (
                          <span>Belum Print</span>
                        )}
                      </span>
                      <span className="text-zinc-300 ml-auto hidden sm:inline" aria-hidden="true">·</span>
                      <span className="text-zinc-400 tabular-nums hidden sm:inline">
                        {formatShortDate(order.createdAt)}
                      </span>
                    </div>
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

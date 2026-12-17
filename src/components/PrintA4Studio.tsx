import { useState } from 'react';
import { ArrowDown, ArrowUp, Check, Download, Layers, Printer, Scissors, X } from 'lucide-react';
import type { OrderRecord } from '../types/order';
import { chunkOrdersForA4 } from '../utils/orderHelpers';
import { getFileBlob } from '../services/indexedDbService';
import { buildMergedA4Pdf, type A4MergeSlot } from '../services/pdfService';

interface PrintA4StudioProps {
  allOrders: OrderRecord[];
  selectedIds: Set<string>;
  onToggleSelected: (id: string) => void;
  onSelectFirstFour: () => void;
  onSelectUnprintedFour: () => void;
  onClearSelection: () => void;
  onTriggerPrintA4: (
    orderedList: OrderRecord[],
    options: { showCutLines: boolean; marginMm: number; gapMm: number }
  ) => void;
}

export function PrintA4Studio({
  allOrders,
  selectedIds,
  onToggleSelected,
  onSelectFirstFour,
  onSelectUnprintedFour,
  onClearSelection,
  onTriggerPrintA4,
}: PrintA4StudioProps) {
  const [showCutLines, setShowCutLines] = useState(true);
  const [marginMm, setMarginMm] = useState(8);
  const [gapMm, setGapMm] = useState(6);
  const [customOrderIds, setCustomOrderIds] = useState<string[]>([]);
  const [isBuildingPdf, setIsBuildingPdf] = useState(false);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);

  // Order the selected items deterministically, honoring user reorder arrows
  const selectedOrders = (() => {
    const map = new Map(allOrders.map((o) => [o.id, o]));
    const ordered: OrderRecord[] = [];
    for (const id of customOrderIds) {
      if (selectedIds.has(id) && map.has(id)) {
        ordered.push(map.get(id)!);
      }
    }
    for (const o of allOrders) {
      if (selectedIds.has(o.id) && !ordered.some((x) => x.id === o.id)) {
        ordered.push(o);
      }
    }
    return ordered;
  })();

  const pages = chunkOrdersForA4(selectedOrders, 4);

  const moveOrder = (id: string, dir: -1 | 1) => {
    const current = selectedOrders.map((o) => o.id);
    const idx = current.indexOf(id);
    if (idx < 0) return;
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= current.length) return;
    const copy = [...current];
    const [removed] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, removed);
    setCustomOrderIds(copy);
  };

  const handleDownloadMergedPdf = async () => {
    if (selectedOrders.length === 0) return;
    setIsBuildingPdf(true);
    setPdfNotice(null);
    try {
      const slots: A4MergeSlot[] = [];
      for (const order of selectedOrders) {
        let pdfBytes: ArrayBuffer | undefined;
        if (order.resiFile && order.resiFile.mimeType === 'application/pdf') {
          const rec = await getFileBlob(order.resiFile.id);
          if (rec) {
            pdfBytes = await rec.blob.arrayBuffer();
          }
        }
        slots.push({
          label: `${order.noPesanan} · ${order.noResi}`,
          pdfBytes,
          imageDataUrl: order.resiFile?.previewDataUrl,
          mimeType: order.resiFile?.mimeType,
        });
      }

      const mergedBytes = await buildMergedA4Pdf(slots, {
        showCutLines,
        marginMm,
        gapMm,
      });

      const blob = new Blob([mergedBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Resi_A4_4in1_${selectedOrders.length}pcs_${new Date().toISOString().slice(0, 10)}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      setPdfNotice(`PDF A4 berhasil dibuat (${pages.length} halaman, ${selectedOrders.length} resi).`);
    } catch {
      setPdfNotice('Gagal menggabungkan PDF. Pastikan file resi valid.');
    } finally {
      setIsBuildingPdf(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Sidebar: Order Picker & Print Configuration */}
      <div className="lg:col-span-4 flex flex-col gap-4">
        <div className="border border-zinc-200 rounded-2xl p-5 bg-white">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-zinc-900">
              Pengaturan Cetak A4 (4-in-1)
            </h2>
            <span className="text-xs font-semibold text-zinc-700 tabular-nums">
              {selectedOrders.length} resi · {pages.length} hal
            </span>
          </div>
          <p className="text-xs text-zinc-500 mt-1">
            Setiap lembar A4 menampung hingga 4 resi Shopee (grid 2×2) dengan ukuran proporsional otomatis.
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onSelectUnprintedFour}
              className="px-3 py-1.5 bg-[#DCF442] hover:bg-[#d2ec32] text-[#121316] text-xs font-semibold rounded-lg transition-colors cursor-pointer"
            >
              Pilih 4 Belum Print
            </button>
            <button
              type="button"
              onClick={onSelectFirstFour}
              className="px-3 py-1.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-xs font-medium rounded-lg transition-colors cursor-pointer"
            >
              Pilih 4 Teratas
            </button>
            {selectedOrders.length > 0 && (
              <button
                type="button"
                onClick={onClearSelection}
                className="px-2.5 py-1.5 text-xs text-zinc-500 hover:text-zinc-900 cursor-pointer"
              >
                Kosongkan
              </button>
            )}
          </div>

          <div className="mt-5 pt-4 border-t border-zinc-100 flex flex-col gap-3">
            <label className="flex items-center justify-between gap-3 text-xs font-medium text-zinc-800 cursor-pointer">
              <span className="inline-flex items-center gap-2">
                <Scissors className="w-4 h-4 text-zinc-500" aria-hidden="true" />
                <span>Tampilkan Garis Potong</span>
              </span>
              <input
                type="checkbox"
                checked={showCutLines}
                onChange={(e) => setShowCutLines(e.target.checked)}
                className="w-4 h-4 accent-[#121316] rounded cursor-pointer"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="a4-margin-select" className="block text-xs text-zinc-500 mb-1">
                  Margin Tepi A4
                </label>
                <select
                  id="a4-margin-select"
                  value={marginMm}
                  onChange={(e) => setMarginMm(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 bg-zinc-50 border border-zinc-200 rounded-lg text-xs font-medium text-zinc-800"
                >
                  <option value={5}>Rapat (5 mm)</option>
                  <option value={8}>Standar (8 mm)</option>
                  <option value={12}>Lega (12 mm)</option>
                </select>
              </div>
              <div>
                <label htmlFor="a4-gap-select" className="block text-xs text-zinc-500 mb-1">
                  Jarak Antar Resi
                </label>
                <select
                  id="a4-gap-select"
                  value={gapMm}
                  onChange={(e) => setGapMm(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 bg-zinc-50 border border-zinc-200 rounded-lg text-xs font-medium text-zinc-800"
                >
                  <option value={3}>3 mm</option>
                  <option value={6}>6 mm</option>
                  <option value={10}>10 mm</option>
                </select>
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-col gap-2">
            <button
              type="button"
              disabled={selectedOrders.length === 0}
              onClick={() => onTriggerPrintA4(selectedOrders, { showCutLines, marginMm, gapMm })}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#121316] hover:bg-zinc-800 disabled:opacity-40 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              <span>Print A4 Sekarang ({selectedOrders.length} Resi)</span>
            </button>

            <button
              type="button"
              disabled={selectedOrders.length === 0 || isBuildingPdf}
              onClick={handleDownloadMergedPdf}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#7C6BF5] hover:bg-[#6a58e6] disabled:opacity-40 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>{isBuildingPdf ? 'Menggabungkan PDF...' : 'Download PDF A4 Gabungan'}</span>
            </button>

            {pdfNotice && (
              <p className="text-xs text-emerald-700 font-medium text-center mt-1">{pdfNotice}</p>
            )}
          </div>
        </div>

        {/* Selected Queue Reorder */}
        {selectedOrders.length > 0 && (
          <div className="border border-zinc-200 rounded-2xl p-4 bg-white">
            <h3 className="font-display text-xs font-bold text-zinc-900 mb-2.5">
              Urutan Slot ({selectedOrders.length})
            </h3>
            <ul className="flex flex-col gap-1.5 max-h-64 overflow-y-auto pr-1">
              {selectedOrders.map((order, index) => (
                <li
                  key={order.id}
                  className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-zinc-50 border border-zinc-200/70 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-mono-code font-semibold text-zinc-900 mr-1.5 tabular-nums">
                      #{index + 1}
                    </span>
                    <span className="font-medium text-zinc-800">{order.penerima}</span>
                    <span className="text-zinc-400 mx-1">·</span>
                    <span className="font-mono-code text-zinc-500">{order.noResi || order.noPesanan}</span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => moveOrder(order.id, -1)}
                      aria-label={`Naikkan ${order.noPesanan}`}
                      className="p-1 text-zinc-500 hover:text-zinc-900 rounded cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveOrder(order.id, 1)}
                      aria-label={`Turunkan ${order.noPesanan}`}
                      className="p-1 text-zinc-500 hover:text-zinc-900 rounded cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleSelected(order.id)}
                      aria-label={`Keluarkan ${order.noPesanan}`}
                      className="p-1 text-zinc-400 hover:text-red-600 rounded cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Quick toggle list from all orders */}
        <div className="border border-zinc-200 rounded-2xl p-4 bg-white">
          <h3 className="font-display text-xs font-bold text-zinc-900 mb-2.5">
            Tambah / Pilih dari Semua Pesanan
          </h3>
          <ul className="flex flex-col gap-1.5 max-h-56 overflow-y-auto pr-1">
            {allOrders.map((order) => {
              const checked = selectedIds.has(order.id);
              return (
                <li key={order.id}>
                  <button
                    type="button"
                    onClick={() => onToggleSelected(order.id)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-xs border transition-colors cursor-pointer ${
                      checked
                        ? 'bg-[#EFEFFE] border-[#7C6BF5]/40 text-zinc-900'
                        : 'bg-white border-zinc-200/70 hover:bg-zinc-50 text-zinc-700'
                    }`}
                  >
                    <div className="min-w-0 truncate">
                      <span className="font-semibold">{order.penerima}</span>
                      <span className="text-zinc-400 mx-1">·</span>
                      <span className="font-mono-code">{order.noResi || order.noPesanan}</span>
                    </div>
                    {checked && <Check className="w-3.5 h-3.5 text-[#5F4EE1] shrink-0" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      {/* Right Preview Canvas: Live A4 2x2 Sheet Preview */}
      <div className="lg:col-span-8 flex flex-col gap-6">
        {pages.length === 0 ? (
          <div className="border-2 border-dashed border-zinc-200 rounded-2xl p-12 text-center bg-[#FAFAFC]">
            <Layers className="w-10 h-10 text-zinc-400 mx-auto mb-3" aria-hidden="true" />
            <h3 className="font-display text-base font-bold text-zinc-900">
              Belum ada resi yang dipilih untuk A4
            </h3>
            <p className="text-sm text-zinc-500 mt-1 max-w-md mx-auto">
              Klik tombol &ldquo;Pilih 4 Belum Print&rdquo; atau centang pesanan di daftar untuk melihat pratinjau lembar A4 (4 resi per halaman).
            </p>
            <button
              type="button"
              onClick={onSelectFirstFour}
              className="mt-4 px-4 py-2 bg-[#DCF442] hover:bg-[#d2ec32] text-[#121316] text-xs font-semibold rounded-xl cursor-pointer"
            >
              Pilih 4 Resi Otomatis
            </button>
          </div>
        ) : (
          pages.map((pageOrders, pageIndex) => (
            <div key={pageIndex} className="flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs text-zinc-500 px-1">
                <span className="font-semibold text-zinc-800 tabular-nums">
                  Halaman A4 #{pageIndex + 1} dari {pages.length}
                </span>
                <span className="tabular-nums">210 × 297 mm · {pageOrders.length} / 4 slot terisi</span>
              </div>

              {/* A4 Aspect Ratio Sheet (210 / 297 ≈ 0.707) */}
              <div
                data-testid={`a4-preview-page-${pageIndex + 1}`}
                className="w-full max-w-[680px] mx-auto bg-white border border-zinc-300 shadow-sm rounded-lg aspect-[210/297] relative overflow-hidden"
                style={{ padding: `${marginMm * 0.9}%` }}
              >
                {showCutLines && (
                  <>
                    <div
                      aria-hidden="true"
                      className="absolute top-2 bottom-2 left-1/2 -translate-x-1/2 border-l border-dashed border-zinc-300 pointer-events-none"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute left-2 right-2 top-1/2 -translate-y-1/2 border-t border-dashed border-zinc-300 pointer-events-none"
                    />
                  </>
                )}

                <div
                  className="w-full h-full grid grid-cols-2 grid-rows-2"
                  style={{ gap: `${gapMm * 0.8}%` }}
                >
                  {[0, 1, 2, 3].map((slotIdx) => {
                    const slotOrder = pageOrders[slotIdx];
                    if (!slotOrder) {
                      return (
                        <div
                          key={slotIdx}
                          className="border border-dashed border-zinc-200 rounded flex items-center justify-center text-[11px] text-zinc-400"
                        >
                          Slot Kosong
                        </div>
                      );
                    }
                    return (
                      <div
                        key={slotOrder.id}
                        className={`relative rounded flex flex-col items-center justify-center overflow-hidden bg-white p-1 ${
                          showCutLines ? 'border border-zinc-200' : ''
                        }`}
                      >
                        {slotOrder.resiFile?.previewDataUrl ? (
                          <img
                            src={slotOrder.resiFile.previewDataUrl}
                            alt={`Resi ${slotOrder.noResi}`}
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <div className="text-center p-3">
                            <p className="font-mono-code text-xs font-bold text-zinc-900">
                              {slotOrder.noResi || slotOrder.noPesanan}
                            </p>
                            <p className="text-[11px] text-zinc-500 mt-1">
                              {slotOrder.penerima} · {slotOrder.qty} pcs
                            </p>
                            <p className="text-[10px] text-amber-700 mt-2">
                              File resi belum diupload
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

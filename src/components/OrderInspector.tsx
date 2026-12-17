import * as React from 'react';
import { getMetaValue } from '../services/indexedDbService';
import { useRef, useState, type ChangeEvent } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Layers,
  Maximize2,
  Printer,
  Trash2,
  Upload,
} from 'lucide-react';
import type { AssetRole, OrderRecord, StoredFileRef } from '../types/order';
import { getOrderTitle, formatFileSize } from '../utils/orderHelpers';

interface OrderInspectorProps {
  order: OrderRecord | null;
  onUploadAsset: (orderId: string, role: AssetRole, file: File) => Promise<void>;
  onDeleteAsset: (orderId: string, role: AssetRole) => Promise<void>;
  onPrintSingleAsset: (order: OrderRecord, role: AssetRole) => void;
  onPrintOrderBundle: (order: OrderRecord) => void;
  onOpenLightbox: (title: string, imageUrl: string, mimeType: string, fileId: string) => void;
  onUpdateOrderNotes: (orderId: string, catatan: string) => Promise<void>;
  onEditBatasKirim: (orderId: string, iso: string) => Promise<void>;
  onRestoreResi: (orderId: string) => Promise<void>;
  onDeleteOrder: (orderId: string) => Promise<void>;
  onQuickLaunchPrintA4: () => void;
}

export function OrderInspector({
  order,
  onUploadAsset,
  onDeleteAsset,
  onPrintSingleAsset,
  onPrintOrderBundle,
  onOpenLightbox,
  onUpdateOrderNotes,
  onEditBatasKirim,
  onRestoreResi,
  onDeleteOrder,
  onQuickLaunchPrintA4,
}: OrderInspectorProps) {
  const [activeAssetTab, setActiveAssetTab] = useState<AssetRole>('resi');
  const [uploadingRole, setUploadingRole] = useState<AssetRole | null>(null);
  const [editingNotes, setEditingNotes] = useState(false);
  const [notesDraft, setNotesDraft] = useState('');
  const replaceInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = async (role: AssetRole, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !order) return;
    setUploadingRole(role);
    try {
      await onUploadAsset(order.id, role, file);
    } finally {
      setUploadingRole(null);
    }
  };

  const getAssetRef = (o: OrderRecord, role: AssetRole): StoredFileRef | undefined => {
    if (role === 'resi') return o.resiFile;
    if (role === 'desain') return o.desainFile;
    return o.mockupFile;
  };

  const assetLabels: Record<AssetRole, { title: string; accept: string; hint: string }> = {
    resi: {
      title: 'Resi Pengiriman',
      accept: '.pdf,image/png,image/jpeg,image/webp',
      hint: 'Upload PDF Resi Shopee atau gambar label pengiriman.',
    },
    desain: {
      title: 'Desain Cetak',
      accept: 'image/png,image/jpeg,image/webp,image/svg+xml,.pdf',
      hint: 'Upload file artwork siap cetak (PNG transparan / JPG / PDF).',
    },
    mockup: {
      title: 'Mockup Produk',
      accept: 'image/png,image/jpeg,image/webp,.pdf',
      hint: 'Upload preview visual totebag untuk panduan sablon & packing.',
    },
  };

  return (
    <aside className="flex flex-col gap-5" aria-label="Preview dan Print Pesanan">
      {!order ? (
        <div className="border border-zinc-200 rounded-2xl p-8 text-center bg-[#F8F8FB]">
          <p className="font-display font-semibold text-zinc-900">Pilih satu pesanan</p>
          <p className="text-sm text-zinc-500 mt-1">
            Klik nomor pesanan atau resi di sebelah kiri untuk preview Resi, Desain, Mockup, dan mencetak langsung.
          </p>
        </div>
      ) : (
        <div className="border border-zinc-200 rounded-2xl bg-white overflow-hidden">
          {/* Inspector Header */}
          <div className="p-5 border-b border-zinc-100 bg-[#FAFAFC]">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs text-zinc-500">
                  {order.kurir || 'Shopee'} · Batas Kirim {order.batasKirim || '-'}
                </p>
                <h2 className="font-display text-lg font-bold text-zinc-900 mt-0.5 truncate">
                  {getOrderTitle(order)}
                </h2>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs">
                  <span className="font-mono-code font-medium text-zinc-800">
                    Pesanan: {order.noPesanan}
                  </span>
                  <span className="text-zinc-300" aria-hidden="true">·</span>
                  <span className="font-mono-code text-zinc-700">
                    Resi: {order.noResi || '-'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onDeleteOrder(order.id)}
                aria-label={`Hapus pesanan ${order.noPesanan}`}
                title="Hapus pesanan"
                className="p-2 text-zinc-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors cursor-pointer shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-3 pt-3 border-t border-zinc-200/70 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-600">
              <span className="truncate max-w-[300px]" title={order.produk}>
                <strong className="text-zinc-900">{order.qty} pcs</strong> · {order.produk}
                {order.variasi ? ` (${order.variasi})` : ''}
              </span>

              <button
                type="button"
                onClick={() => onPrintOrderBundle(order)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#121316] hover:bg-zinc-800 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Print Paket Lengkap</span>
              </button>
            </div>

            {order.resiFile?.mimeType === 'application/pdf' && order.batasKirimIso && (
              <ResiDateEditor
                key={`${order.id}-${order.resiFile.updatedAt}`}
                order={order}
                onEdit={onEditBatasKirim}
                onRestore={onRestoreResi}
              />
            )}

            {/* Editable production note */}
            <div className="mt-2.5">
              {editingNotes ? (
                <form
                  className="flex items-center gap-2"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await onUpdateOrderNotes(order.id, notesDraft);
                    setEditingNotes(false);
                  }}
                >
                  <input
                    type="text"
                    value={notesDraft}
                    onChange={(e) => setNotesDraft(e.target.value)}
                    placeholder="Catatan produksi / packing..."
                    className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-900"
                  />
                  <button
                    type="submit"
                    className="px-2.5 py-1.5 bg-zinc-900 text-white text-xs font-medium rounded-lg cursor-pointer"
                  >
                    Simpan
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingNotes(false)}
                    className="px-2 py-1.5 text-xs text-zinc-500 cursor-pointer"
                  >
                    Batal
                  </button>
                </form>
              ) : (
                <div className="flex items-center justify-between gap-2 text-xs text-zinc-500">
                  <span className="truncate">
                    Catatan: <span className="text-zinc-700">{order.catatan || 'Belum ada catatan'}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setNotesDraft(order.catatan || '');
                      setEditingNotes(true);
                    }}
                    className="text-zinc-700 hover:text-black underline shrink-0 cursor-pointer"
                  >
                    Ubah
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* 3-Tab Asset Switcher: Resi | Desain | Mockup */}
          <div className="px-5 pt-3 border-b border-zinc-100 flex items-center gap-2" role="tablist" aria-label="Dokumen pesanan">
            {(['resi', 'desain', 'mockup'] as AssetRole[]).map((role) => {
              const ref = getAssetRef(order, role);
              const active = activeAssetTab === role;
              return (
                <button
                  key={role}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveAssetTab(role)}
                  className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'border-[#121316] text-[#121316]'
                      : 'border-transparent text-zinc-500 hover:text-zinc-900'
                  }`}
                >
                  {role === 'resi' ? (
                    <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span className="capitalize">{role}</span>
                  {ref && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />}
                </button>
              );
            })}
          </div>

          {/* Active Asset Preview Canvas */}
          {(() => {
            const currentRef = getAssetRef(order, activeAssetTab);
            const meta = assetLabels[activeAssetTab];
            const isUploading = uploadingRole === activeAssetTab;

            if (!currentRef) {
              return (
                <div className="p-6 text-center">
                  <div className="border-2 border-dashed border-zinc-200 rounded-2xl p-8 bg-[#FAFAFC]">
                    <Upload className="w-8 h-8 text-zinc-400 mx-auto mb-2" aria-hidden="true" />
                    <p className="font-display font-semibold text-sm text-zinc-900">
                      Belum ada file {meta.title}
                    </p>
                    <p className="text-xs text-zinc-500 mt-1 max-w-xs mx-auto">{meta.hint}</p>
                    <label className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-[#DCF442] hover:bg-[#d2ec32] text-[#121316] text-xs font-semibold rounded-xl cursor-pointer transition-colors">
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{isUploading ? 'Memproses...' : `Upload ${meta.title}`}</span>
                      <input
                        type="file"
                        accept={meta.accept}
                        onChange={(e) => handleFileChange(activeAssetTab, e)}
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>
              );
            }

            return (
              <div className="p-5 flex flex-col gap-3.5">
                <div className="relative rounded-xl border border-zinc-200 bg-[#F4F5F7] overflow-hidden flex items-center justify-center min-h-[280px] max-h-[380px]">
                  {currentRef.previewDataUrl ? (
                    <img
                      src={currentRef.previewDataUrl}
                      alt={`Preview ${meta.title} ${order.noPesanan}`}
                      className="max-h-[360px] w-auto object-contain mx-auto p-2"
                    />
                  ) : (
                    <div className="p-8 text-center text-zinc-500 text-xs">
                      Preview tidak tersedia untuk format ini ({currentRef.name})
                    </div>
                  )}

                  {currentRef.previewDataUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenLightbox(
                          `${meta.title} · ${order.noPesanan}`,
                          currentRef.previewDataUrl!,
                          currentRef.mimeType,
                          currentRef.id
                        )
                      }
                      aria-label={`Perbesar preview ${meta.title}`}
                      className="absolute top-3 right-3 p-2 bg-white/95 hover:bg-white border border-zinc-200 text-zinc-800 rounded-xl shadow-xs transition-colors cursor-pointer"
                    >
                      <Maximize2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
                  <div className="min-w-0 truncate">
                    <span className="font-medium text-zinc-800">{currentRef.name}</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatFileSize(currentRef.size)}</span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => replaceInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-zinc-200 hover:border-zinc-400 text-zinc-800 font-medium rounded-lg cursor-pointer transition-colors"
                    >
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{isUploading ? 'Menyimpan...' : 'Ganti'}</span>
                    </button>
                    <input
                      ref={replaceInputRef}
                      type="file"
                      accept={meta.accept}
                      onChange={(e) => handleFileChange(activeAssetTab, e)}
                      className="sr-only"
                    />

                    <button
                      type="button"
                      onClick={() => onPrintSingleAsset(order, activeAssetTab)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#121316] hover:bg-zinc-800 text-white font-semibold rounded-lg transition-colors cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Print {activeAssetTab === 'resi' ? 'Resi' : activeAssetTab === 'desain' ? 'Desain' : 'Mockup'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteAsset(order.id, activeAssetTab)}
                      aria-label={`Hapus file ${activeAssetTab}`}
                      className="p-1.5 text-zinc-400 hover:text-red-600 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* Bottom-Right Lavender Quick-Launch Card matching visual reference */}
      <div className="rounded-2xl bg-gradient-to-br from-[#7C6BF5] to-[#5F4EE1] p-5 text-white border border-[#5B4CE2] flex flex-col justify-between gap-4">
        <div>
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-lg font-bold tracking-tight">
              Print A4 Gabungan (4 Resi)
            </h3>
            <Layers className="w-5 h-5 text-white/80 shrink-0" aria-hidden="true" />
          </div>
          <p className="text-xs text-white/85 mt-1.5 leading-relaxed">
            Hemat kertas & waktu packing: gabungkan 4 resi Shopee terpilih ke satu lembar A4 ukuran presisi siap potong.
          </p>
        </div>

        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onQuickLaunchPrintA4}
            className="inline-flex items-center gap-2 px-4 py-2 bg-white hover:bg-zinc-100 text-[#121316] text-xs font-bold rounded-xl transition-colors whitespace-nowrap cursor-pointer"
          >
            <span>Buka Studio Print A4</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <span className="text-xs text-white/80 font-medium tabular-nums">
            2×2 Kuadran A4
          </span>
        </div>
      </div>
    </aside>
  );
}

function ResiDateEditor({
  order,
  onEdit,
  onRestore,
}: {
  order: OrderRecord;
  onEdit: (orderId: string, iso: string) => Promise<void>;
  onRestore: (orderId: string) => Promise<void>;
}) {
  const [iso, setIso] = React.useState(order.batasKirimIso);
  const [edited, setEdited] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    getMetaValue(`resi_asli_${order.id}`).then((v) => setEdited(Boolean(v)));
  }, [order.id]);

  const run = async (job: () => Promise<void>) => {
    setBusy(true);
    try {
      await job();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
      <label className="flex items-center gap-2 text-zinc-600">
        Batas kirim di resi
        <input
          type="date"
          value={iso}
          onChange={(e) => setIso(e.target.value)}
          className="px-2 py-1 bg-white border border-zinc-300 rounded-lg"
        />
      </label>
      <button
        type="button"
        disabled={busy || !iso || iso === order.batasKirimIso}
        onClick={() => {
          if (window.confirm('Timpa file resi dengan tanggal baru? Batas kirim di Shopee tidak ikut berubah.'))
            run(() => onEdit(order.id, iso));
        }}
        className="px-2.5 py-1.5 bg-zinc-900 text-white font-medium rounded-lg cursor-pointer disabled:opacity-40"
      >
        Timpa file asli
      </button>
      {edited && (
        <button
          type="button"
          disabled={busy}
          onClick={() => run(() => onRestore(order.id))}
          className="px-2.5 py-1.5 border border-zinc-300 bg-white rounded-lg cursor-pointer disabled:opacity-40"
        >
          Kembalikan ke asli
        </button>
      )}
    </div>
  );
}

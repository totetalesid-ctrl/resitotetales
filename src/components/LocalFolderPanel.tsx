import { useRef, useState, type ChangeEvent } from 'react';
import { CheckCircle2, FolderOpen, FolderSync, HardDrive, RefreshCw, UploadCloud } from 'lucide-react';
import type { FolderSyncSummary, OrderRecord } from '../types/order';
import { isFileSystemAccessSupported } from '../services/localFolderService';
import { formatShortDate } from '../utils/orderHelpers';

interface LocalFolderPanelProps {
  orders: OrderRecord[];
  connectedFolderName?: string;
  hasSavedHandle: boolean;
  lastSyncSummary: FolderSyncSummary | null;
  onPickDirectory: () => Promise<void>;
  onReconnectAndSync: () => Promise<void>;
  onFallbackDirectoryInput: (files: FileList) => Promise<void>;
  onExportAllToConnectedFolder: () => Promise<void>;
  onReloadSamples: () => Promise<void>;
}

export function LocalFolderPanel({
  orders,
  connectedFolderName,
  hasSavedHandle,
  lastSyncSummary,
  onPickDirectory,
  onReconnectAndSync,
  onFallbackDirectoryInput,
  onExportAllToConnectedFolder,
  onReloadSamples,
}: LocalFolderPanelProps) {
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fallbackInputRef = useRef<HTMLInputElement | null>(null);
  const fsSupported = isFileSystemAccessSupported();

  const handleChooseFolder = async () => {
    setErrorMsg(null);
    if (!fsSupported) {
      fallbackInputRef.current?.click();
      return;
    }
    setBusy(true);
    try {
      await onPickDirectory();
    } catch (err) {
      const e = err as Error;
      if (e?.name !== 'AbortError') {
        setErrorMsg('Browser memblokir dialog folder langsung di iframe ini. Gunakan tombol "Baca Folder via Browser" di samping.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleReconnect = async () => {
    setErrorMsg(null);
    setBusy(true);
    try {
      await onReconnectAndSync();
    } catch {
      setErrorMsg('Gagal sinkronisasi ulang folder. Silakan pilih ulang folder lokal Anda.');
    } finally {
      setBusy(false);
    }
  };

  const handleFallbackInput = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      await onFallbackDirectoryInput(files);
    } catch {
      setErrorMsg('Gagal membaca file dari folder yang dipilih.');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleExportAll = async () => {
    setErrorMsg(null);
    setBusy(true);
    try {
      await onExportAllToConnectedFolder();
    } catch {
      setErrorMsg('Gagal mengekspor data ke folder lokal.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-7 flex flex-col gap-5">
        <div className="border border-zinc-200 rounded-2xl p-6 bg-white">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-bold text-zinc-900">
                Penyimpanan & Sinkronisasi Folder Lokal
              </h2>
              <p className="text-sm text-zinc-600 mt-1">
                Pilih folder di komputer Anda (misalnya <span className="font-mono-code text-zinc-800">D:\Totetales\Orders</span>). Resi, desain, dan mockup yang Anda taruh di folder itu dicocokkan otomatis ke pesanan lewat <strong className="text-zinc-800">No. Resi / No. Pesanan pada nama file</strong>. Satu pesanan hanya punya satu file per jenis, tidak ada yang ganda.
              </p>
            </div>
            <div className="p-3 rounded-2xl bg-[#EFEFFE] text-[#5F4EE1] shrink-0">
              <HardDrive className="w-6 h-6" aria-hidden="true" />
            </div>
          </div>

          <div className="mt-5 p-4 rounded-xl bg-[#F8F8FB] border border-zinc-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs text-zinc-500">Status Penyimpanan Lokal</p>
              <p className="font-display font-bold text-sm text-zinc-900 mt-0.5">
                {connectedFolderName
                  ? `Terhubung ke folder "${connectedFolderName}"`
                  : 'Database Browser (IndexedDB) aktif · Belum terhubung ke folder disk'}
              </p>
              {lastSyncSummary && (
                <p className="text-xs text-zinc-500 mt-0.5 tabular-nums">
                  Sinkronisasi terakhir: {formatShortDate(lastSyncSummary.syncedAt)} · {lastSyncSummary.scannedFiles} file dipindai
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={handleChooseFolder}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#DCF442] hover:bg-[#d2ec32] text-[#121316] text-xs font-bold rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                <FolderOpen className="w-4 h-4" aria-hidden="true" />
                <span>{busy ? 'Memproses...' : 'Pilih Folder di Komputer'}</span>
              </button>

              {hasSavedHandle && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleReconnect}
                  className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#121316] hover:bg-zinc-800 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sinkronisasi Folder</span>
                </button>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={() => fallbackInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-3.5 py-2 bg-white border border-zinc-300 hover:border-zinc-500 text-zinc-800 text-xs font-medium rounded-xl transition-colors cursor-pointer"
              >
                <UploadCloud className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Baca Folder via Browser</span>
              </button>

              <input
                ref={fallbackInputRef}
                type="file"
                webkitdirectory=""
                multiple
                onChange={handleFallbackInput}
                className="sr-only"
              />
            </div>
          </div>

          {errorMsg && (
            <p className="mt-3 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
              {errorMsg}
            </p>
          )}

          {connectedFolderName && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-zinc-100">
              <span className="text-xs text-zinc-600">
                Tulis file yang belum ada di folder <strong className="text-zinc-900">{connectedFolderName}</strong> (file yang sudah ada tidak digandakan).
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={handleExportAll}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold rounded-xl cursor-pointer"
              >
                <FolderSync className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tulis Semua ke Folder</span>
              </button>
            </div>
          )}

          {lastSyncSummary && (
            <div className="mt-5 p-4 rounded-xl bg-emerald-50/70 border border-emerald-200">
              <div className="flex items-center gap-2 text-emerald-900 font-display font-bold text-sm">
                <CheckCircle2 className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                <span>Ringkasan Sinkronisasi ({lastSyncSummary.folderName})</span>
              </div>
              <div className="mt-2 grid grid-cols-3 sm:grid-cols-6 gap-3 text-xs">
                <div>
                  <span className="text-emerald-700 block">File Dipindai</span>
                  <strong className="text-sm text-emerald-950 tabular-nums">{lastSyncSummary.scannedFiles}</strong>
                </div>
                <div>
                  <span className="text-emerald-700 block">Pesanan Baru</span>
                  <strong className="text-sm text-emerald-950 tabular-nums">{lastSyncSummary.importedOrders}</strong>
                </div>
                <div>
                  <span className="text-emerald-700 block">Aset Dicocokkan</span>
                  <strong className="text-sm text-emerald-950 tabular-nums">{lastSyncSummary.matchedAssets}</strong>
                </div>
                <div>
                  <span className="text-emerald-700 block">Tidak Berubah</span>
                  <strong className="text-sm text-emerald-950 tabular-nums">{lastSyncSummary.unchangedFiles ?? 0}</strong>
                </div>
                <div>
                  <span className="text-emerald-700 block">File Ganda Dilewati</span>
                  <strong className="text-sm text-emerald-950 tabular-nums">{lastSyncSummary.duplicatesSkipped ?? 0}</strong>
                </div>
                <div>
                  <span className="text-emerald-700 block">Tidak Cocok</span>
                  <strong className="text-sm text-emerald-950 tabular-nums">{lastSyncSummary.unmatchedFiles ?? 0}</strong>
                </div>
              </div>
              {lastSyncSummary.notes.length > 0 && (
                <ul className="mt-2 text-xs text-emerald-800 list-disc list-inside">
                  {lastSyncSummary.notes.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <div className="border border-zinc-200 rounded-2xl p-5 bg-white flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display font-bold text-sm text-zinc-900">Data Contoh Totetales</h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Muat ulang 4 pesanan contoh beserta PDF resi asli untuk pengujian fitur.
            </p>
          </div>
          <button
            type="button"
            onClick={onReloadSamples}
            className="px-3.5 py-2 bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-xs font-semibold rounded-xl cursor-pointer"
          >
            Muat Ulang Data Contoh
          </button>
        </div>
      </div>

      {/* Right Info Card: Recommended Folder Layout & GitHub Pages Hosting */}
      <div className="lg:col-span-5 flex flex-col gap-5">
        <div className="border border-zinc-200 rounded-2xl p-5 bg-[#FAFAFC]">
          <h3 className="font-display font-bold text-sm text-zinc-900">
            Struktur Folder yang Dibaca Otomatis
          </h3>
          <p className="text-xs text-zinc-600 mt-1">
            Namai file dengan No. Pesanan atau No. Resi. PDF resi dibaca isinya, jadi namanya bebas. Gambar yang namanya hanya kode dianggap desain; mockup butuh folder <span className="font-mono-code">Mockup/</span> atau kata "mockup".
          </p>
          <pre className="mt-3 p-3.5 rounded-xl bg-[#121316] text-zinc-100 font-mono-code text-xs leading-relaxed overflow-x-auto">
{`Totetales-Orders/
├── orders-index.json
├── Resi/
│   └── 2612163CG17MSM.pdf
├── Desain/
│   ├── 2612163CG17MSM.png
│   └── SPXID06555399120A.png
└── Mockup/
    └── 2612163CG17MSM.jpg`}
          </pre>
          <ul className="mt-3 text-xs text-zinc-600 list-disc list-inside space-y-1">
            <li>Nama file boleh No. Pesanan <em>atau</em> No. Resi, keduanya menuju pesanan yang sama.</li>
            <li>Salinan seperti <span className="font-mono-code">NAMA (1).png</span> dianggap ganda: hanya yang terbaru dipakai.</li>
            <li>Sinkron berjalan otomatis saat halaman dibuka dan saat Anda kembali ke tab ini.</li>
          </ul>
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-[#7C6BF5] to-[#5F4EE1] p-5 text-white border border-[#5B4CE2]">
          <h3 className="font-display font-bold text-sm">Siap Deploy di GitHub Pages</h3>
          <p className="text-xs text-white/85 mt-1.5 leading-relaxed">
            Aplikasi ini 100% statis. Push ke branch <span className="font-mono-code bg-white/15 px-1.5 py-0.5 rounded">main</span> dan GitHub Actions membangun serta menerbitkannya. Akses folder komputer memakai Chrome atau Edge lewat HTTPS.
          </p>
        </div>
      </div>
    </div>
  );
}

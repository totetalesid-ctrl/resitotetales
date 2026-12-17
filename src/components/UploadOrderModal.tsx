import { useState, type ChangeEvent, type FormEvent } from 'react';
import { FileText, Image as ImageIcon, Sparkles, Upload, X } from 'lucide-react';
import { blobToDataUrl, extractAndRenderPdf } from '../services/pdfService';

export interface NewOrderPayload {
  noPesanan: string;
  noResi: string;
  penerima: string;
  kurir: string;
  produk: string;
  variasi: string;
  qty: number;
  batasKirim: string;
  catatan: string;
  resiFile?: { file: File; previewDataUrl?: string };
  desainFile?: { file: File; previewDataUrl?: string };
  mockupFile?: { file: File; previewDataUrl?: string };
}

interface UploadOrderModalProps {
  onClose: () => void;
  onCreateOrder: (payload: NewOrderPayload) => Promise<void>;
}

export function UploadOrderModal({ onClose, onCreateOrder }: UploadOrderModalProps) {
  const [noPesanan, setNoPesanan] = useState('');
  const [noResi, setNoResi] = useState('');
  const [penerima, setPenerima] = useState('');
  const [kurir, setKurir] = useState('SPX Express');
  const [produk, setProduk] = useState('Custom Totebag');
  const [variasi, setVariasi] = useState('');
  const [qty, setQty] = useState(1);
  const [batasKirim, setBatasKirim] = useState('');
  const [catatan, setCatatan] = useState('');

  const [resiFile, setResiFile] = useState<{ file: File; previewDataUrl?: string } | undefined>();
  const [desainFile, setDesainFile] = useState<{ file: File; previewDataUrl?: string } | undefined>();
  const [mockupFile, setMockupFile] = useState<{ file: File; previewDataUrl?: string } | undefined>();

  const [parsingPdf, setParsingPdf] = useState(false);
  const [autoFillInfo, setAutoFillInfo] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleResiChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setAutoFillInfo(null);

    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      setParsingPdf(true);
      try {
        const buf = await file.arrayBuffer();
        const extracted = await extractAndRenderPdf(buf);
        setResiFile({ file, previewDataUrl: extracted.previewDataUrl });
        if (extracted.parsed.noPesanan) setNoPesanan(extracted.parsed.noPesanan);
        if (extracted.parsed.noResi) setNoResi(extracted.parsed.noResi);
        if (extracted.parsed.penerima) setPenerima(extracted.parsed.penerima);
        if (extracted.parsed.kurir) setKurir(extracted.parsed.kurir);
        if (extracted.parsed.produk) setProduk(extracted.parsed.produk);
        if (extracted.parsed.variasi) setVariasi(extracted.parsed.variasi);
        if (extracted.parsed.qty > 0) setQty(extracted.parsed.qty);
        if (extracted.parsed.batasKirim) setBatasKirim(extracted.parsed.batasKirim);

        setAutoFillInfo('Data resi Shopee berhasil dibaca otomatis dari PDF.');
      } catch {
        setResiFile({ file });
        setErrorMsg('PDF tersimpan, namun teks tidak dapat diekstrak otomatis. Silakan isi No. Pesanan & Resi.');
      } finally {
        setParsingPdf(false);
      }
    } else {
      const dataUrl = await blobToDataUrl(file);
      setResiFile({ file, previewDataUrl: dataUrl });
    }
  };

  const handleImageSlot = async (
    slot: 'desain' | 'mockup',
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    let previewDataUrl: string | undefined;
    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      try {
        const extracted = await extractAndRenderPdf(await file.arrayBuffer());
        previewDataUrl = extracted.previewDataUrl;
      } catch {
        previewDataUrl = undefined;
      }
    } else {
      previewDataUrl = await blobToDataUrl(file);
    }

    if (slot === 'desain') setDesainFile({ file, previewDataUrl });
    else setMockupFile({ file, previewDataUrl });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!noPesanan.trim() && !noResi.trim()) {
      setErrorMsg('Isi minimal No. Pesanan atau No. Resi terlebih dahulu.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      await onCreateOrder({
        noPesanan: noPesanan.trim() || noResi.trim(),
        noResi: noResi.trim(),
        penerima: penerima.trim() || 'Pelanggan Shopee',
        kurir: kurir.trim() || 'SPX Express',
        produk: produk.trim() || 'Custom Totebag',
        variasi: variasi.trim(),
        qty: Math.max(1, Number(qty) || 1),
        batasKirim: batasKirim.trim(),
        catatan: catatan.trim(),
        resiFile,
        desainFile,
        mockupFile,
      });
      onClose();
    } catch {
      setErrorMsg('Gagal menyimpan pesanan. Silakan coba lagi.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tambah Pesanan Baru"
      className="no-print fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-zinc-200 max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-zinc-100 flex items-center justify-between gap-4 bg-[#121316] text-white">
          <div>
            <h2 className="font-display text-base font-bold">Tambah Pesanan &amp; Upload Berkas</h2>
            <p className="text-xs text-zinc-400">
              Upload PDF resi Shopee untuk mengisi No. Pesanan &amp; No. Resi otomatis.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal tambah pesanan"
            className="p-1.5 text-zinc-400 hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto flex flex-col gap-5">
          {/* 3 File Upload Slots */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="border-2 border-dashed border-zinc-300 hover:border-zinc-900 rounded-xl p-3.5 text-center cursor-pointer bg-[#FAFAFC] transition-colors">
              <FileText className="w-5 h-5 text-zinc-700 mx-auto mb-1" aria-hidden="true" />
              <span className="block text-xs font-bold text-zinc-900">1. File Resi (PDF/Img)</span>
              <span className="block text-[11px] text-zinc-500 mt-0.5 truncate">
                {parsingPdf ? 'Membaca PDF...' : resiFile ? resiFile.file.name : 'Pilih File Resi'}
              </span>
              <input
                type="file"
                accept=".pdf,image/png,image/jpeg,image/webp"
                onChange={handleResiChange}
                className="sr-only"
              />
            </label>

            <label className="border-2 border-dashed border-zinc-300 hover:border-zinc-900 rounded-xl p-3.5 text-center cursor-pointer bg-[#FAFAFC] transition-colors">
              <ImageIcon className="w-5 h-5 text-zinc-700 mx-auto mb-1" aria-hidden="true" />
              <span className="block text-xs font-bold text-zinc-900">2. File Desain</span>
              <span className="block text-[11px] text-zinc-500 mt-0.5 truncate">
                {desainFile ? desainFile.file.name : 'PNG / JPG / PDF'}
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml,.pdf"
                onChange={(e) => handleImageSlot('desain', e)}
                className="sr-only"
              />
            </label>

            <label className="border-2 border-dashed border-zinc-300 hover:border-zinc-900 rounded-xl p-3.5 text-center cursor-pointer bg-[#FAFAFC] transition-colors">
              <Upload className="w-5 h-5 text-zinc-700 mx-auto mb-1" aria-hidden="true" />
              <span className="block text-xs font-bold text-zinc-900">3. Mockup Produk</span>
              <span className="block text-[11px] text-zinc-500 mt-0.5 truncate">
                {mockupFile ? mockupFile.file.name : 'PNG / JPG / PDF'}
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,.pdf"
                onChange={(e) => handleImageSlot('mockup', e)}
                className="sr-only"
              />
            </label>
          </div>

          {autoFillInfo && (
            <div className="flex items-center gap-2 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5">
              <Sparkles className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
              <span>{autoFillInfo}</span>
            </div>
          )}

          {errorMsg && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="inp-no-pesanan" className="block text-xs font-semibold text-zinc-800 mb-1">
                No. Pesanan Shopee *
              </label>
              <input
                id="inp-no-pesanan"
                type="text"
                value={noPesanan}
                onChange={(e) => setNoPesanan(e.target.value)}
                placeholder="Contoh: 2612163CG17MSM"
                className="w-full px-3 py-2 border border-zinc-300 rounded-xl text-sm font-mono-code focus:outline-none focus:border-zinc-900"
              />
            </div>

            <div>
              <label htmlFor="inp-no-resi" className="block text-xs font-semibold text-zinc-800 mb-1">
                No. Resi Pengiriman
              </label>
              <input
                id="inp-no-resi"
                type="text"
                value={noResi}
                onChange={(e) => setNoResi(e.target.value)}
                placeholder="Contoh: SPXID06555344638C"
                className="w-full px-3 py-2 border border-zinc-300 rounded-xl text-sm font-mono-code focus:outline-none focus:border-zinc-900"
              />
            </div>

            <div>
              <label htmlFor="inp-penerima" className="block text-xs font-semibold text-zinc-800 mb-1">
                Nama Penerima
              </label>
              <input
                id="inp-penerima"
                type="text"
                value={penerima}
                onChange={(e) => setPenerima(e.target.value)}
                placeholder="Contoh: Rizma"
                className="w-full px-3 py-2 border border-zinc-300 rounded-xl text-sm focus:outline-none focus:border-zinc-900"
              />
            </div>

            <div>
              <label htmlFor="inp-batas-kirim" className="block text-xs font-semibold text-zinc-800 mb-1">
                Batas Kirim (DD-MM-YYYY)
              </label>
              <input
                id="inp-batas-kirim"
                type="text"
                value={batasKirim}
                onChange={(e) => setBatasKirim(e.target.value)}
                placeholder="Contoh: 24-12-2026"
                className="w-full px-3 py-2 border border-zinc-300 rounded-xl text-sm font-mono-code focus:outline-none focus:border-zinc-900"
              />
            </div>

            <div>
              <label htmlFor="inp-produk" className="block text-xs font-semibold text-zinc-800 mb-1">
                Produk
              </label>
              <input
                id="inp-produk"
                type="text"
                value={produk}
                onChange={(e) => setProduk(e.target.value)}
                className="w-full px-3 py-2 border border-zinc-300 rounded-xl text-sm focus:outline-none focus:border-zinc-900"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label htmlFor="inp-variasi" className="block text-xs font-semibold text-zinc-800 mb-1">
                  Variasi
                </label>
                <input
                  id="inp-variasi"
                  type="text"
                  value={variasi}
                  onChange={(e) => setVariasi(e.target.value)}
                  placeholder="Biru Navy"
                  className="w-full px-3 py-2 border border-zinc-300 rounded-xl text-sm focus:outline-none focus:border-zinc-900"
                />
              </div>
              <div>
                <label htmlFor="inp-qty" className="block text-xs font-semibold text-zinc-800 mb-1">
                  Qty
                </label>
                <input
                  id="inp-qty"
                  type="number"
                  min={1}
                  value={qty}
                  onChange={(e) => setQty(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-zinc-300 rounded-xl text-sm tabular-nums focus:outline-none focus:border-zinc-900"
                />
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="inp-catatan" className="block text-xs font-semibold text-zinc-800 mb-1">
              Catatan Produksi / Packing
            </label>
            <input
              id="inp-catatan"
              type="text"
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="Misal: Sablon 2 sisi, kantong dalam, kirim sore"
              className="w-full px-3 py-2 border border-zinc-300 rounded-xl text-sm focus:outline-none focus:border-zinc-900"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-zinc-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-zinc-600 hover:text-zinc-900 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 bg-[#DCF442] hover:bg-[#d2ec32] text-[#121316] text-sm font-bold rounded-xl transition-colors cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Menyimpan...' : 'Simpan Pesanan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

import { Download, X } from 'lucide-react';
import { getFileBlob } from '../services/indexedDbService';

interface LightboxModalProps {
  title: string;
  imageUrl: string;
  fileId: string;
  onClose: () => void;
}

export function LightboxModal({ title, imageUrl, fileId, onClose }: LightboxModalProps) {
  const handleDownloadOriginal = async () => {
    const rec = await getFileBlob(fileId);
    if (!rec) return;
    const url = URL.createObjectURL(rec.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = rec.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="no-print fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-zinc-200 max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-zinc-200 flex items-center justify-between gap-4">
          <h3 className="font-display font-bold text-sm text-zinc-900 truncate">{title}</h3>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadOriginal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-xs font-medium rounded-lg cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Unduh File Asli</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup preview"
              className="p-1.5 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-[#F4F5F7] p-6 flex items-center justify-center">
          <img
            src={imageUrl}
            alt={title}
            className="max-w-full max-h-[74vh] object-contain rounded-lg shadow-sm bg-white"
          />
        </div>
      </div>
    </div>
  );
}

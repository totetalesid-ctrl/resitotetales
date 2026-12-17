import type { OrderRecord } from '../types/order';
import { chunkOrdersForA4 } from '../utils/orderHelpers';

export type PrintJob =
  | {
      kind: 'single_asset';
      title: string;
      subtitle: string;
      imageUrl: string;
    }
  | {
      kind: 'order_bundle';
      order: OrderRecord;
    }
  | {
      kind: 'a4_grid';
      orders: OrderRecord[];
      showCutLines: boolean;
      marginMm: number;
      gapMm: number;
    };

interface PrintRenderLayerProps {
  job: PrintJob | null;
}

export function PrintRenderLayer({ job }: PrintRenderLayerProps) {
  if (!job) return null;

  if (job.kind === 'single_asset') {
    return (
      <div className="hidden print-only-root">
        <div className="a4-print-page p-[10mm] flex flex-col justify-between bg-white">
          <div className="flex items-center justify-between border-b border-zinc-300 pb-2 mb-3 text-xs">
            <strong className="font-display text-sm">{job.title}</strong>
            <span className="font-mono-code text-zinc-600">{job.subtitle}</span>
          </div>
          <div className="flex-1 flex items-center justify-center overflow-hidden">
            <img src={job.imageUrl} alt={job.title} className="max-w-full max-h-full object-contain" />
          </div>
        </div>
      </div>
    );
  }

  if (job.kind === 'order_bundle') {
    const { order } = job;
    const pages: Array<{ label: string; img?: string }> = [];
    if (order.resiFile?.previewDataUrl) pages.push({ label: 'RESI PENGIRIMAN', img: order.resiFile.previewDataUrl });
    if (order.desainFile?.previewDataUrl) pages.push({ label: 'DESAIN CETAK', img: order.desainFile.previewDataUrl });
    if (order.mockupFile?.previewDataUrl) pages.push({ label: 'MOCKUP PRODUK', img: order.mockupFile.previewDataUrl });

    return (
      <div className="hidden print-only-root">
        {pages.map((p, idx) => (
          <div key={idx} className="a4-print-page p-[10mm] flex flex-col bg-white">
            <div className="flex items-center justify-between border-b border-zinc-300 pb-2 mb-4 text-xs">
              <span>
                <strong>{p.label}</strong> · {order.penerima} ({order.qty} pcs)
              </span>
              <span className="font-mono-code">
                {order.noPesanan} / {order.noResi}
              </span>
            </div>
            <div className="flex-1 flex items-center justify-center overflow-hidden">
              {p.img && <img src={p.img} alt={p.label} className="max-w-full max-h-full object-contain" />}
            </div>
          </div>
        ))}
      </div>
    );
  }

  // A4 4-in-1 Grid
  const pages = chunkOrdersForA4(job.orders, 4);
  return (
    <div className="hidden print-only-root">
      {pages.map((pageOrders, pageIndex) => (
        <div
          key={pageIndex}
          className="a4-print-page relative bg-white"
          style={{ padding: `${job.marginMm}mm` }}
        >
          {job.showCutLines && (
            <>
              <div
                style={{
                  position: 'absolute',
                  top: '4mm',
                  bottom: '4mm',
                  left: '50%',
                  borderLeft: '0.4mm dashed #94A3B8',
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  left: '4mm',
                  right: '4mm',
                  top: '50%',
                  borderTop: '0.4mm dashed #94A3B8',
                }}
              />
            </>
          )}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gridTemplateRows: '1fr 1fr',
              gap: `${job.gapMm}mm`,
              width: '100%',
              height: '100%',
            }}
          >
            {[0, 1, 2, 3].map((slotIdx) => {
              const slotOrder = pageOrders[slotIdx];
              if (!slotOrder) return <div key={slotIdx} />;
              return (
                <div
                  key={slotOrder.id}
                  style={{
                    border: job.showCutLines ? '0.2mm solid #CBD5E1' : 'none',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    overflow: 'hidden',
                    padding: '1.5mm',
                  }}
                >
                  {slotOrder.resiFile?.previewDataUrl ? (
                    <img
                      src={slotOrder.resiFile.previewDataUrl}
                      alt={slotOrder.noResi}
                      style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                    />
                  ) : (
                    <div style={{ textAlign: 'center', fontSize: '11pt' }}>
                      <strong>{slotOrder.noResi || slotOrder.noPesanan}</strong>
                      <div>{slotOrder.penerima}</div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

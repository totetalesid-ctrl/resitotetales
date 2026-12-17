import type { OrderRecord } from '../types/order';
import { getAllOrders, getMetaValue, saveFileBlob, saveOrdersBulk, setMetaValue } from './indexedDbService';
import { extractAndRenderPdf } from './pdfService';

function drawCanvasToBlob(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): Promise<{ blob: Blob; dataUrl: string }> {
  return new Promise((resolve) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    draw(ctx, width, height);
    const dataUrl = canvas.toDataURL('image/png');
    canvas.toBlob((blob) => {
      resolve({ blob: blob || new Blob(), dataUrl });
    }, 'image/png');
  });
}

function createSampleDesignGraphic(
  title: string,
  subtitle: string,
  accentColor: string,
  bgTint: string
) {
  return drawCanvasToBlob(900, 900, (ctx, w, h) => {
    ctx.fillStyle = bgTint;
    ctx.fillRect(0, 0, w, h);

    // Minimalist botanical & typographic custom totebag artwork
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 10;
    ctx.strokeRect(70, 70, w - 140, h - 140);

    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.arc(w / 2, 340, 145, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(w / 2 - 36, 320, 42, 0, Math.PI * 2);
    ctx.arc(w / 2 + 40, 355, 30, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = accentColor;
    ctx.font = '700 64px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, w / 2, 600);

    ctx.fillStyle = '#334155';
    ctx.font = '500 32px "DM Sans", sans-serif';
    ctx.fillText(subtitle, w / 2, 665);

    ctx.fillStyle = '#64748B';
    ctx.font = '600 22px "JetBrains Mono", monospace';
    ctx.fillText('TOTETALES CUSTOM PRINT ARTWORK', w / 2, 760);
  });
}

function createSampleMockupGraphic(
  bagColor: string,
  labelTitle: string,
  badgeText: string,
  inkColor: string
) {
  return drawCanvasToBlob(900, 1050, (ctx, w, h) => {
    // Clean studio backdrop
    ctx.fillStyle = '#F4F4F6';
    ctx.fillRect(0, 0, w, h);

    // Soft studio floor shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.08)';
    ctx.beginPath();
    ctx.ellipse(w / 2, 920, 230, 26, 0, 0, Math.PI * 2);
    ctx.fill();

    // Totebag handles
    ctx.strokeStyle = bagColor;
    ctx.lineWidth = 34;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(310, 310);
    ctx.bezierCurveTo(310, 120, 590, 120, 590, 310);
    ctx.stroke();

    // Totebag body
    ctx.fillStyle = bagColor;
    ctx.beginPath();
    ctx.roundRect(210, 300, 480, 590, 24);
    ctx.fill();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Pocket stitching detail
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(234, 326, 432, 540);
    ctx.setLineDash([]);

    // Printed artwork area on totebag
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.roundRect(295, 420, 310, 310, 16);
    ctx.fill();

    ctx.fillStyle = inkColor;
    ctx.beginPath();
    ctx.arc(w / 2, 535, 62, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0F172A';
    ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(labelTitle, w / 2, 650);

    ctx.fillStyle = '#475569';
    ctx.font = '500 20px "DM Sans", sans-serif';
    ctx.fillText(badgeText, w / 2, 690);
  });
}

function createSampleResiGraphic(opts: {
  noResi: string;
  noPesanan: string;
  penerima: string;
  kota: string;
  batasKirim: string;
  produk: string;
  variasi: string;
  qty: number;
  kodeSortir: string;
}) {
  return drawCanvasToBlob(740, 1060, (ctx, w, h) => {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, w - 48, h - 48);

    // Header
    ctx.fillStyle = '#EE4D2D';
    ctx.font = '800 36px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Shopee', 46, 78);

    ctx.fillStyle = '#0F172A';
    ctx.font = '800 38px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('STD', w / 2, 78);

    ctx.fillStyle = '#EA580C';
    ctx.textAlign = 'right';
    ctx.font = '800 36px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('SPX', w - 46, 78);

    ctx.textAlign = 'left';
    ctx.beginPath();
    ctx.moveTo(24, 102);
    ctx.lineTo(w - 24, 102);
    ctx.stroke();

    // Sort code + Barcode box
    ctx.strokeRect(24, 102, 220, 175);
    ctx.fillStyle = '#0F172A';
    ctx.font = '800 56px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(opts.kodeSortir, 134, 205);

    ctx.textAlign = 'left';
    ctx.font = '600 22px "JetBrains Mono", monospace';
    ctx.fillText(`No. Resi: ${opts.noResi}`, 265, 140);

    // Simulated crisp barcode bars
    for (let x = 265; x < w - 50; x += 9) {
      const barW = ((x * 7) % 5) + 2;
      ctx.fillRect(x, 162, barW, 96);
    }

    ctx.beginPath();
    ctx.moveTo(24, 277);
    ctx.lineTo(w - 24, 277);
    ctx.stroke();

    // Receiver & Sender
    ctx.font = '700 24px "DM Sans", sans-serif';
    ctx.fillText(`Penerima: ${opts.penerima}`, 44, 322);
    ctx.fillText('Pengirim: Totetales', 420, 322);

    ctx.font = '400 21px "DM Sans", sans-serif';
    ctx.fillStyle = '#334155';
    ctx.fillText(opts.kota, 44, 362);
    ctx.fillText('KAB. SUKOHARJO', 420, 362);

    ctx.fillStyle = '#0F172A';
    ctx.fillRect(44, 396, w - 88, 44);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 22px "DM Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(opts.kota.toUpperCase(), w / 2, 426);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#0F172A';
    ctx.font = '700 24px "DM Sans", sans-serif';
    ctx.fillText(`Batas Kirim: ${opts.batasKirim}`, 44, 495);
    ctx.fillText(`No. Pesanan: ${opts.noPesanan}`, 44, 538);

    // Bottom barcode
    for (let x = 44; x < 430; x += 8) {
      const barW = ((x * 13) % 4) + 2;
      ctx.fillRect(x, 565, barW, 74);
    }

    // QR placeholder grid
    ctx.strokeRect(530, 485, 160, 160);
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 6; c++) {
        if ((r + c) % 2 === 0 || (r * c) % 3 === 0) {
          ctx.fillRect(546 + c * 22, 501 + r * 22, 18, 18);
        }
      }
    }

    ctx.beginPath();
    ctx.moveTo(24, 676);
    ctx.lineTo(w - 24, 676);
    ctx.stroke();

    // Product table
    ctx.font = '700 21px "DM Sans", sans-serif';
    ctx.fillText('#  Nama Produk', 44, 718);
    ctx.fillText('Variasi', 430, 718);
    ctx.fillText('Qty', 640, 718);

    ctx.font = '500 20px "DM Sans", sans-serif';
    ctx.fillText(`1  ${opts.produk}`, 44, 764, 365);
    ctx.fillText(opts.variasi, 430, 764, 185);
    ctx.font = '700 26px "JetBrains Mono", monospace';
    ctx.fillText(String(opts.qty), 646, 764);

    ctx.font = '600 20px "JetBrains Mono", monospace';
    ctx.fillText(`Pesan: (${opts.noPesanan}) (${opts.noResi})`, 44, 860);
  });
}

export async function seedInitialOrdersIfNeeded(): Promise<OrderRecord[]> {
  const existing = await getAllOrders();
  const alreadySeeded = await getMetaValue<boolean>('initial_seed_done');

  if (existing.length > 0 || alreadySeeded) {
    return existing;
  }

  return createSampleOrders();
}

export async function createSampleOrders(): Promise<OrderRecord[]> {
  const orders: OrderRecord[] = [];
  const now = Date.now();

  // 1. Order based on the user's real attached Shopee PDF (RESI_17_d562e3b5.pdf)
  let realPdfBuffer: ArrayBuffer | null = null;
  let realPdfPreview = '';
  let parsedReal = {
    noPesanan: '2612163CG17MSM',
    noResi: 'SPXID06555344638C',
    penerima: 'Rizma',
    pengirim: 'Totetales',
    kurir: 'SPX Express',
    produk: 'TAS LIPAT CUSTOM TOTEBAG, Totebag Souvenir Pernikahan',
    variasi: 'Print Tas + Kantong, Biru Navy',
    qty: 50,
    berat: '1650 gr',
    batasKirim: '24-12-2026',
    batasKirimIso: '2026-12-24',
  };

  try {
    const resp = await fetch('./assets/aistudio/RESI_17_d562e3b5.pdf');
    if (resp.ok) {
      realPdfBuffer = await resp.arrayBuffer();
      const extracted = await extractAndRenderPdf(realPdfBuffer);
      realPdfPreview = extracted.previewDataUrl;
      if (extracted.parsed.noPesanan) parsedReal.noPesanan = extracted.parsed.noPesanan;
      if (extracted.parsed.noResi) parsedReal.noResi = extracted.parsed.noResi;
    }
  } catch {
    // Fallback to synthetic resi if asset fetch unavailable
  }

  const d1 = await createSampleDesignGraphic('RIZMA WEDDING', '24 · 12 · 2026', '#1E3A8A', '#F8FAFC');
  const m1 = await createSampleMockupGraphic('#1E3A8A', 'RIZMA', 'Biru Navy · 50 pcs', '#1E3A8A');

  const id1 = 'ord_seed_1';
  const f1ResiId = `file_${id1}_resi`;
  const f1DesainId = `file_${id1}_desain`;
  const f1MockupId = `file_${id1}_mockup`;

  if (realPdfBuffer) {
    await saveFileBlob({
      id: f1ResiId,
      blob: new Blob([realPdfBuffer], { type: 'application/pdf' }),
      name: 'RESI_17_d562e3b5.pdf',
      mimeType: 'application/pdf',
    });
  } else {
    const fallbackResi = await createSampleResiGraphic({
      noResi: parsedReal.noResi,
      noPesanan: parsedReal.noPesanan,
      penerima: parsedReal.penerima,
      kota: 'Matraman, Jakarta Timur',
      batasKirim: parsedReal.batasKirim,
      produk: 'Tas Lipat Custom Totebag',
      variasi: 'Biru Navy',
      qty: 50,
      kodeSortir: 'A-201',
    });
    realPdfPreview = fallbackResi.dataUrl;
    await saveFileBlob({
      id: f1ResiId,
      blob: fallbackResi.blob,
      name: 'RESI_2612163CG17MSM.png',
      mimeType: 'image/png',
    });
  }

  await saveFileBlob({
    id: f1DesainId,
    blob: d1.blob,
    name: 'desain_rizma_navy.png',
    mimeType: 'image/png',
  });
  await saveFileBlob({
    id: f1MockupId,
    blob: m1.blob,
    name: 'mockup_rizma_navy.png',
    mimeType: 'image/png',
  });

  orders.push({
    id: id1,
    ...parsedReal,
    createdAt: new Date(now - 1000 * 60 * 30).toISOString(),
    updatedAt: new Date(now - 1000 * 60 * 30).toISOString(),
    printedResi: false,
    printedDesain: false,
    printedMockup: false,
    catatan: 'Souvenir pernikahan · Print Tas + Kantong depan',
    resiFile: {
      id: f1ResiId,
      name: realPdfBuffer ? 'RESI_17_d562e3b5.pdf' : 'RESI_2612163CG17MSM.png',
      mimeType: realPdfBuffer ? 'application/pdf' : 'image/png',
      size: realPdfBuffer ? realPdfBuffer.byteLength : 82400,
      updatedAt: new Date(now).toISOString(),
      previewDataUrl: realPdfPreview,
    },
    desainFile: {
      id: f1DesainId,
      name: 'desain_rizma_navy.png',
      mimeType: 'image/png',
      size: d1.blob.size,
      updatedAt: new Date(now).toISOString(),
      previewDataUrl: d1.dataUrl,
    },
    mockupFile: {
      id: f1MockupId,
      name: 'mockup_rizma_navy.png',
      mimeType: 'image/png',
      size: m1.blob.size,
      updatedAt: new Date(now).toISOString(),
      previewDataUrl: m1.dataUrl,
    },
  });

  // 2–4: Additional realistic custom totebag orders for immediate 4-in-1 A4 print testing
  const extraSeeds = [
    {
      id: 'ord_seed_2',
      noPesanan: '2612164AB92KLP',
      noResi: 'SPXID06555399120A',
      penerima: 'Nadia Putri',
      kota: 'Kebayoran Baru, Jakarta Selatan',
      batasKirim: '19-12-2026',
      batasKirimIso: '2026-12-19',
      produk: 'Totebag Kanvas Drill Custom DTF',
      variasi: 'Broken White · 35x40cm',
      qty: 25,
      berat: '2100 gr',
      kodeSortir: 'B-104',
      bagColor: '#E7E5E4',
      inkColor: '#0F172A',
      designBg: '#FAFAF9',
      designTitle: 'KAMPUS EXPO',
      designSub: 'Seminar Nasional 2026',
      catatan: 'Prioritas kirim cepat · DTF A3 depan',
      hoursAgo: 4,
      printed: false,
      includeMockup: true,
    },
    {
      id: 'ord_seed_3',
      noPesanan: '2612165MN18QWE',
      noResi: 'SPXID06555411874B',
      penerima: 'Dimas Pratama',
      kota: 'Coblong, Kota Bandung',
      batasKirim: '21-12-2026',
      batasKirimIso: '2026-12-21',
      produk: 'Totebag Blacu Souvenir Seminar',
      variasi: 'Natural Cream · Sablon 2 Warna',
      qty: 100,
      berat: '3400 gr',
      kodeSortir: 'C-312',
      bagColor: '#D6D3D1',
      inkColor: '#6D28D9',
      designBg: '#F5F3FF',
      designTitle: 'CREATIVE FEST',
      designSub: 'Bandung Design Week',
      catatan: 'Packing karung + bubble wrap',
      hoursAgo: 12,
      printed: true,
      includeMockup: true,
    },
    {
      id: 'ord_seed_4',
      noPesanan: '2612166RT45ZXC',
      noResi: 'SPXID06555482910D',
      penerima: 'Sinta Maharani',
      kota: 'Gubeng, Kota Surabaya',
      batasKirim: '22-12-2026',
      batasKirimIso: '2026-12-22',
      produk: 'Tas Lipat Custom Komunitas',
      variasi: 'Hitam Pekat · Sablon Putih',
      qty: 30,
      berat: '980 gr',
      kodeSortir: 'D-088',
      bagColor: '#18181B',
      inkColor: '#16A34A',
      designBg: '#ECFDF5',
      designTitle: 'EARTH CLUB',
      designSub: 'Zero Waste Community',
      catatan: 'Menunggu approval mockup tambahan',
      hoursAgo: 26,
      printed: false,
      includeMockup: false,
    },
  ];

  for (const item of extraSeeds) {
    const resiGraphic = await createSampleResiGraphic({
      noResi: item.noResi,
      noPesanan: item.noPesanan,
      penerima: item.penerima,
      kota: item.kota,
      batasKirim: item.batasKirim,
      produk: item.produk,
      variasi: item.variasi,
      qty: item.qty,
      kodeSortir: item.kodeSortir,
    });
    const designGraphic = await createSampleDesignGraphic(
      item.designTitle,
      item.designSub,
      item.inkColor,
      item.designBg
    );

    const rId = `file_${item.id}_resi`;
    const dId = `file_${item.id}_desain`;

    await saveFileBlob({
      id: rId,
      blob: resiGraphic.blob,
      name: `RESI_${item.noPesanan}.png`,
      mimeType: 'image/png',
    });
    await saveFileBlob({
      id: dId,
      blob: designGraphic.blob,
      name: `desain_${item.noPesanan}.png`,
      mimeType: 'image/png',
    });

    let mockupRef: OrderRecord['mockupFile'] = undefined;
    if (item.includeMockup) {
      const mockupGraphic = await createSampleMockupGraphic(
        item.bagColor,
        item.designTitle,
        item.variasi,
        item.inkColor
      );
      const mId = `file_${item.id}_mockup`;
      await saveFileBlob({
        id: mId,
        blob: mockupGraphic.blob,
        name: `mockup_${item.noPesanan}.png`,
        mimeType: 'image/png',
      });
      mockupRef = {
        id: mId,
        name: `mockup_${item.noPesanan}.png`,
        mimeType: 'image/png',
        size: mockupGraphic.blob.size,
        updatedAt: new Date(now - item.hoursAgo * 3600 * 1000).toISOString(),
        previewDataUrl: mockupGraphic.dataUrl,
      };
    }

    orders.push({
      id: item.id,
      noPesanan: item.noPesanan,
      noResi: item.noResi,
      penerima: item.penerima,
      pengirim: 'Totetales',
      kurir: 'SPX Express',
      produk: item.produk,
      variasi: item.variasi,
      qty: item.qty,
      berat: item.berat,
      batasKirim: item.batasKirim,
      batasKirimIso: item.batasKirimIso,
      createdAt: new Date(now - item.hoursAgo * 3600 * 1000).toISOString(),
      updatedAt: new Date(now - item.hoursAgo * 3600 * 1000).toISOString(),
      printedResi: item.printed,
      printedDesain: item.printed,
      printedMockup: false,
      catatan: item.catatan,
      resiFile: {
        id: rId,
        name: `RESI_${item.noPesanan}.png`,
        mimeType: 'image/png',
        size: resiGraphic.blob.size,
        updatedAt: new Date(now - item.hoursAgo * 3600 * 1000).toISOString(),
        previewDataUrl: resiGraphic.dataUrl,
      },
      desainFile: {
        id: dId,
        name: `desain_${item.noPesanan}.png`,
        mimeType: 'image/png',
        size: designGraphic.blob.size,
        updatedAt: new Date(now - item.hoursAgo * 3600 * 1000).toISOString(),
        previewDataUrl: designGraphic.dataUrl,
      },
      mockupFile: mockupRef,
    });
  }

  await saveOrdersBulk(orders);
  await setMetaValue('initial_seed_done', true);
  return orders;
}

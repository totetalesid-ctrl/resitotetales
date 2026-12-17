import type { AssetRole } from '../types/order';

export interface ParsedShopeeResi {
  noPesanan: string;
  noResi: string;
  penerima: string;
  pengirim: string;
  kurir: string;
  produk: string;
  variasi: string;
  qty: number;
  berat: string;
  batasKirim: string;
  batasKirimIso: string;
}

/**
 * Converts DD-MM-YYYY or DD/MM/YYYY into YYYY-MM-DD for deterministic date sorting.
 */
export function parseIndonesianDateToIso(dateStr: string): string {
  const cleaned = dateStr.trim();
  const match = cleaned.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (!match) return '';
  const day = match[1].padStart(2, '0');
  const month = match[2].padStart(2, '0');
  const year = match[3];
  return `${year}-${month}-${day}`;
}

/**
 * Parses extracted OCR/PDF text from a Shopee shipping label into structured order metadata.
 */
export function parseShopeeLabelText(rawText: string): ParsedShopeeResi {
  const text = rawText.replace(/\r/g, '\n');
  const flat = text.replace(/\s+/g, ' ').trim();

  // 1. No. Resi
  let noResi = '';
  const resiLabelMatch = flat.match(/No\.?\s*Resi\s*[:\-]?\s*([A-Z0-9]{8,24})/i);
  if (resiLabelMatch) {
    noResi = resiLabelMatch[1].toUpperCase();
  } else {
    // Fallback to common Indonesian courier tracking patterns (SPXID..., JP..., JX..., CM..., TKP...)
    const fallbackResi = flat.match(/\b(SPXID[A-Z0-9]{8,}|JP\d{8,}|JX\d{8,}|CM\d{8,}|ID\d{10,}|TKP[A-Z0-9]{6,})\b/i);
    if (fallbackResi) {
      noResi = fallbackResi[1].toUpperCase();
    }
  }

  // 2. No. Pesanan
  let noPesanan = '';
  const pesananMatch = flat.match(/No\.?\s*Pesanan\s*[:\-]?\s*([A-Z0-9]{10,20})/i);
  if (pesananMatch) {
    noPesanan = pesananMatch[1].toUpperCase();
  } else {
    const pesanParenMatch = flat.match(/Pesan\s*:\s*\(([A-Z0-9]{10,20})\)/i);
    if (pesanParenMatch) {
      noPesanan = pesanParenMatch[1].toUpperCase();
    }
  }

  // 3. Kurir
  let kurir = 'Shopee Express';
  if (/SPX/i.test(flat)) kurir = 'SPX Express';
  else if (/J&T|JNT/i.test(flat)) kurir = 'J&T Express';
  else if (/\bJNE\b/i.test(flat)) kurir = 'JNE';
  else if (/SiCepat/i.test(flat)) kurir = 'SiCepat';
  else if (/AnterAja/i.test(flat)) kurir = 'AnterAja';
  else if (/Ninja/i.test(flat)) kurir = 'Ninja Xpress';

  // 4. Penerima & Pengirim
  let penerima = '';
  const penerimaInline = text.match(/Penerima\s*:\s*([^\n]+)/i);
  if (penerimaInline && penerimaInline[1].trim() && !/^(No\.|Pengirim|HOME)/i.test(penerimaInline[1].trim())) {
    penerima = penerimaInline[1].replace(/Pengirim.*$/i, '').trim();
  } else {
    // Handle OCR column reorder where Penerima: is on its own line and name appears later
    const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
    const phoneIdx = lines.findIndex((l) => /^(?:\+?62|0)8\d{7,12}$/.test(l));
    if (phoneIdx > 0) {
      const candidate = lines[phoneIdx - 1];
      if (candidate.length >= 2 && candidate.length <= 40 && !/(KAB\.|KOTA|JAKARTA|Jl|Jalan|Berat)/i.test(candidate)) {
        penerima = candidate;
      }
    }
  }

  let pengirim = 'Totetales';
  const pengirimInline = text.match(/Pengirim\s*:\s*([^\n]+)/i);
  if (pengirimInline && pengirimInline[1].trim()) {
    pengirim = pengirimInline[1].trim();
  } else if (/Totetales/i.test(flat)) {
    pengirim = 'Totetales';
  }

  // 5. Batas Kirim
  let batasKirim = '';
  const deadlineMatch = flat.match(/Batas\s*Kirim\s*[:\-]?\s*[-]?\s*(\d{1,2}[-/]\d{1,2}[-/]\d{4})/i);
  if (deadlineMatch) {
    batasKirim = deadlineMatch[1].replace(/\//g, '-');
  } else {
    const anyDate = flat.match(/\b(\d{2}-\d{2}-20\d{2})\b/);
    if (anyDate) batasKirim = anyDate[1];
  }
  const batasKirimIso = batasKirim ? parseIndonesianDateToIso(batasKirim) : '';

  // 6. Berat
  let berat = '';
  const beratMatch = flat.match(/Berat\s*[:\-]?\s*(\d+(?:[.,]\d+)?\s*(?:gr|g|kg))/i) || flat.match(/\b(\d{2,5}\s*gr)\b/i);
  if (beratMatch) {
    berat = beratMatch[1].trim();
  }

  // 7. Produk, Variasi & Qty
  let produk = 'Custom Totebag';
  let variasi = '';
  let qty = 1;

  // Look for table pattern: 1 <Product Name> ... <Variasi> <Qty>
  const tableSection = text.split(/#\s*Nama\s*Produk/i)[1] || '';
  if (tableSection) {
    const beforePesan = tableSection.split(/Pesan\s*:/i)[0] || tableSection;
    const itemMatch = beforePesan.match(/\b1\s+([\s\S]+?)\s+(\d{1,4})\s*$/);
    if (itemMatch) {
      const body = itemMatch[1].replace(/\s+/g, ' ').trim();
      qty = parseInt(itemMatch[2], 10) || 1;
      // Split product and variation heuristically if "Print ..." or common separator exists
      const varSplit =
        body.match(/^(.*?)(Print\s+Tas.*)$/i) ||
        body.match(/^(.*?),\s*(Putih|Hitam|Biru.*|Navy.*|Cream|Kanvas.*|Polos.*)$/i);
      if (varSplit && varSplit[1].trim().length > 8) {
        produk = varSplit[1].replace(/,\s*$/, '').trim();
        variasi = varSplit[2].trim();
      } else {
        produk = body;
      }
    }
  } else {
    const qtyMatch = flat.match(/\bQty\s*[:\-]?\s*(\d{1,4})\b/i);
    if (qtyMatch) qty = parseInt(qtyMatch[1], 10) || 1;
  }

  return {
    noPesanan,
    noResi,
    penerima,
    pengirim,
    kurir,
    produk,
    variasi,
    qty,
    berat,
    batasKirim,
    batasKirimIso,
  };
}

/**
 * Classifies a file from a local folder into 'resi', 'desain', or 'mockup' based on filename & path.
 */
export function classifyAssetRole(filePathOrName: string): AssetRole | null {
  const lower = filePathOrName.toLowerCase();
  const ext = lower.split('.').pop() || '';
  const isImage = ['png', 'jpg', 'jpeg', 'webp', 'svg'].includes(ext);
  const isPdf = ext === 'pdf';

  if (!isImage && !isPdf) return null;

  if (/(mockup|mock[-_ ]?up|preview[-_ ]?tas|tote[-_ ]?preview)/i.test(lower)) {
    return 'mockup';
  }
  if (/(desain|design|artwork|sablon|dtf|sublim|print[-_ ]?file)/i.test(lower)) {
    return 'desain';
  }
  if (/(resi|label|waybill|awb|spxid)/i.test(lower) || isPdf) {
    return 'resi';
  }
  return null;
}

/**
 * Extracts likely Shopee Order ID or Tracking ID tokens from a filename or folder path.
 */
export function extractOrderTokensFromPath(filePath: string): {
  noPesanan?: string;
  noResi?: string;
} {
  const upper = filePath.toUpperCase();
  const resiMatch = upper.match(/(SPXID[A-Z0-9]{8,}|JP\d{8,}|JX\d{8,}|CM\d{8,}|TKP[A-Z0-9]{6,})/);
  // Shopee Order IDs typically start with 2 digits (year) + 2 digits (month) + 2 digits (day) + 8 alnum
  const orderMatch = upper.match(/\b(2[4-9](?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])[A-Z0-9]{6,10})\b/);
  return {
    noResi: resiMatch?.[1],
    noPesanan: orderMatch?.[1],
  };
}

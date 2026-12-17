import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

type PdfJs = typeof import('pdfjs-dist');

/** Menimpa tulisan tanggal batas kirim di PDF resi pada posisi yang sama. Format tanggal: DD-MM-YYYY. */
export async function replaceResiDate(
  pdfjs: PdfJs,
  source: Uint8Array,
  oldDate: string,
  newDate: string
): Promise<Uint8Array> {
  const reader = await pdfjs.getDocument({ data: source.slice() }).promise;
  const doc = await PDFDocument.load(source.slice());
  const font = await doc.embedFont(StandardFonts.Helvetica);
  let found = 0;

  for (let p = 1; p <= reader.numPages; p++) {
    const { items } = await (await reader.getPage(p)).getTextContent();
    for (const item of items) {
      if (!('str' in item) || !item.str.includes(oldDate)) continue;
      const [a, b, , , x, y] = item.transform as number[];
      if (b !== 0 || a <= 0) continue; // teks miring/vertikal tidak disentuh
      const text = item.str.replace(oldDate, newDate);
      const h = item.height || a;
      const size = Math.min(h, (h * item.width) / font.widthOfTextAtSize(item.str, h));
      const page = doc.getPage(p - 1);
      page.drawRectangle({
        x: x - 0.5,
        y: y - h * 0.22,
        width: Math.max(item.width, font.widthOfTextAtSize(text, size)) + 1,
        height: h * 1.1,
        color: rgb(1, 1, 1),
      });
      page.drawText(text, { x, y, size, font, color: rgb(0, 0, 0) });
      found++;
    }
  }
  if (!found) throw new Error(`Tanggal ${oldDate} tidak ditemukan sebagai teks di PDF resi.`);
  return doc.save();
}

import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PDFDocument, rgb } from 'pdf-lib';
import { parseShopeeLabelText, type ParsedShopeeResi } from '../utils/shopeeParser';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface PdfExtractionResult {
  text: string;
  parsed: ParsedShopeeResi;
  previewDataUrl: string;
}

/**
 * Extracts text from a PDF buffer and renders page 1 to a crisp PNG data URL.
 */
export async function extractAndRenderPdf(buffer: ArrayBuffer): Promise<PdfExtractionResult> {
  const dataCopy = buffer.slice(0);
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(dataCopy) });
  const pdf = await loadingTask.promise;

  let fullText = '';
  let previewDataUrl = '';

  const maxTextPages = Math.min(pdf.numPages, 2);
  for (let p = 1; p <= maxTextPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const pageText = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ');
    fullText += pageText + '\n';

    if (p === 1) {
      const viewport = page.getViewport({ scale: 2.2 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        previewDataUrl = canvas.toDataURL('image/png');
      }
    }
  }

  return {
    text: fullText.trim(),
    parsed: parseShopeeLabelText(fullText),
    previewDataUrl,
  };
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function dataUrlToUint8Array(dataUrl: string): Promise<Uint8Array> {
  const res = await fetch(dataUrl);
  const buf = await res.arrayBuffer();
  return new Uint8Array(buf);
}

export interface A4MergeSlot {
  label: string;
  pdfBytes?: ArrayBuffer;
  imageDataUrl?: string;
  mimeType?: string;
}

export interface A4MergeOptions {
  showCutLines: boolean;
  marginMm: number;
  gapMm: number;
}

const MM_TO_PT = 2.83464567;
const A4_WIDTH_PT = 595.28;
const A4_HEIGHT_PT = 841.89;

/**
 * Generates a print-ready A4 PDF placing up to 4 shipping labels per page (2x2 grid)
 * with automatic aspect-ratio scaling and optional cut guide lines.
 */
export async function buildMergedA4Pdf(
  slots: A4MergeSlot[],
  options: A4MergeOptions
): Promise<Uint8Array> {
  const outDoc = await PDFDocument.create();
  const marginPt = Math.max(4, options.marginMm) * MM_TO_PT;
  const gapPt = Math.max(2, options.gapMm) * MM_TO_PT;

  const cellWidth = (A4_WIDTH_PT - marginPt * 2 - gapPt) / 2;
  const cellHeight = (A4_HEIGHT_PT - marginPt * 2 - gapPt) / 2;

  for (let i = 0; i < slots.length; i += 4) {
    const page = outDoc.addPage([A4_WIDTH_PT, A4_HEIGHT_PT]);
    const batch = slots.slice(i, i + 4);

    if (options.showCutLines) {
      const midX = A4_WIDTH_PT / 2;
      const midY = A4_HEIGHT_PT / 2;
      page.drawLine({
        start: { x: midX, y: marginPt / 2 },
        end: { x: midX, y: A4_HEIGHT_PT - marginPt / 2 },
        thickness: 0.6,
        color: rgb(0.75, 0.78, 0.82),
        dashArray: [4, 4],
      });
      page.drawLine({
        start: { x: marginPt / 2, y: midY },
        end: { x: A4_WIDTH_PT - marginPt / 2, y: midY },
        thickness: 0.6,
        color: rgb(0.75, 0.78, 0.82),
        dashArray: [4, 4],
      });
    }

    for (let idx = 0; idx < batch.length; idx++) {
      const slot = batch[idx];
      const col = idx % 2; // 0 = left, 1 = right
      const row = Math.floor(idx / 2); // 0 = top, 1 = bottom

      const cellX = marginPt + col * (cellWidth + gapPt);
      // PDF coordinates start from bottom-left
      const cellY = A4_HEIGHT_PT - marginPt - (row + 1) * cellHeight - row * gapPt;

      if (options.showCutLines) {
        page.drawRectangle({
          x: cellX,
          y: cellY,
          width: cellWidth,
          height: cellHeight,
          borderColor: rgb(0.86, 0.88, 0.91),
          borderWidth: 0.5,
        });
      }

      const innerPad = 4;
      const maxW = cellWidth - innerPad * 2;
      const maxH = cellHeight - innerPad * 2;

      if (slot.pdfBytes && slot.mimeType === 'application/pdf') {
        try {
          const srcPdf = await PDFDocument.load(slot.pdfBytes);
          const [embeddedPage] = await outDoc.embedPdf(srcPdf, [0]);
          const scale = Math.min(maxW / embeddedPage.width, maxH / embeddedPage.height);
          const drawW = embeddedPage.width * scale;
          const drawH = embeddedPage.height * scale;
          const drawX = cellX + (cellWidth - drawW) / 2;
          const drawY = cellY + (cellHeight - drawH) / 2;
          page.drawPage(embeddedPage, { x: drawX, y: drawY, width: drawW, height: drawH });
          continue;
        } catch {
          // Fallback to preview image below if source PDF cannot be embedded
        }
      }

      if (slot.imageDataUrl) {
        const imgBytes = await dataUrlToUint8Array(slot.imageDataUrl);
        const isJpg =
          slot.imageDataUrl.startsWith('data:image/jpeg') ||
          slot.imageDataUrl.startsWith('data:image/jpg');
        const embeddedImg = isJpg
          ? await outDoc.embedJpg(imgBytes)
          : await outDoc.embedPng(imgBytes);
        const scale = Math.min(maxW / embeddedImg.width, maxH / embeddedImg.height);
        const drawW = embeddedImg.width * scale;
        const drawH = embeddedImg.height * scale;
        const drawX = cellX + (cellWidth - drawW) / 2;
        const drawY = cellY + (cellHeight - drawH) / 2;
        page.drawImage(embeddedImg, { x: drawX, y: drawY, width: drawW, height: drawH });
      }
    }
  }

  return outDoc.save();
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyAssetRole,
  extractOrderTokensFromPath,
  parseIndonesianDateToIso,
  parseShopeeLabelText,
} from './shopeeParser';

const SAMPLE_SHOPEE_OCR = `
Penerima:
No. Resi: SPXID06555344638C
Totetales
Pondok Muslimah Kost, Jalan Gugus Depan
No. 1, RT.3/RW.2, Pal Meriem, Palmeriam,
MATRAMAN, KOTA JAKARTA TIMUR, DKI JAKARTA
Rizma
6282220573771
Berat: 1650 gr
Batas Kirim: 24-12-2026
# Nama Produk SKU Variasi Qty
1 TAS LIPAT CUSTOM TOTEBAG, Totebag Souvenir Pernikahan, Print Tas + Kantong,Biru Navy 50
Pesan: (2612163CG17MSM) (SPXID06555344638C)
STD
Pengirim: Totetales
No.Pesanan: 2612163CG17MSM
`;

test('parseIndonesianDateToIso converts DD-MM-YYYY properly', () => {
  assert.equal(parseIndonesianDateToIso('24-12-2026'), '2026-12-24');
  assert.equal(parseIndonesianDateToIso('5/1/2027'), '2027-01-05');
  assert.equal(parseIndonesianDateToIso('invalid'), '');
});

test('parseShopeeLabelText extracts real Totetales Shopee label fields', () => {
  const parsed = parseShopeeLabelText(SAMPLE_SHOPEE_OCR);
  assert.equal(parsed.noResi, 'SPXID06555344638C');
  assert.equal(parsed.noPesanan, '2612163CG17MSM');
  assert.equal(parsed.penerima, 'Rizma');
  assert.equal(parsed.pengirim, 'Totetales');
  assert.equal(parsed.kurir, 'SPX Express');
  assert.equal(parsed.batasKirim, '24-12-2026');
  assert.equal(parsed.batasKirimIso, '2026-12-24');
  assert.equal(parsed.qty, 50);
  assert.equal(parsed.berat, '1650 gr');
  assert.match(parsed.produk, /TAS LIPAT CUSTOM TOTEBAG/i);
  assert.match(parsed.variasi, /Print Tas \+ Kantong,Biru Navy/i);
});

test('classifyAssetRole classifies resi, desain, and mockup paths', () => {
  assert.equal(classifyAssetRole('orders/2612163CG17MSM/RESI_17.pdf'), 'resi');
  assert.equal(classifyAssetRole('orders/2612163CG17MSM/desain_biru_navy.png'), 'desain');
  assert.equal(classifyAssetRole('orders/2612163CG17MSM/mockup_totebag.jpg'), 'mockup');
  assert.equal(classifyAssetRole('orders/2612163CG17MSM/notes.txt'), null);
});

test('extractOrderTokensFromPath finds order and resi codes in file paths', () => {
  const tokens = extractOrderTokensFromPath('Totetales/2612163CG17MSM/SPXID06555344638C_resi.pdf');
  assert.equal(tokens.noPesanan, '2612163CG17MSM');
  assert.equal(tokens.noResi, 'SPXID06555344638C');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import type { OrderRecord } from '../types/order';
import {
  canonicalRelativePath,
  dedupeOrders,
  extractCodes,
  findOrderForPath,
  inferAssetRole,
  normalizeCode,
  pickWinners,
  stripCopySuffix,
  type SyncCandidate,
} from './syncMatcher';

function makeOrder(overrides: Partial<OrderRecord>): OrderRecord {
  return {
    id: 'o1',
    noPesanan: '2612163CG17MSM',
    noResi: 'SPXID06555344638C',
    penerima: 'Rizma',
    pengirim: 'Totetales',
    kurir: 'SPX Express',
    produk: 'Totebag',
    variasi: '',
    qty: 1,
    berat: '',
    batasKirim: '',
    batasKirimIso: '',
    createdAt: '2026-12-16T10:00:00.000Z',
    updatedAt: '2026-12-16T10:00:00.000Z',
    printedResi: false,
    printedDesain: false,
    printedMockup: false,
    catatan: '',
    ...overrides,
  };
}

test('normalizeCode and stripCopySuffix clean browser duplicate names', () => {
  assert.equal(normalizeCode('spxid-0655 5344638c'), 'SPXID06555344638C');
  assert.equal(stripCopySuffix('2612163CG17MSM (1)'), '2612163CG17MSM');
  assert.equal(stripCopySuffix('2612163CG17MSM - Copy'), '2612163CG17MSM');
  assert.equal(stripCopySuffix('2612163CG17MSM (2) (1)'), '2612163CG17MSM');
});

test('extractCodes finds order number and tracking number', () => {
  assert.deepEqual(extractCodes('desain_2612163CG17MSM'), { noResi: undefined, noPesanan: '2612163CG17MSM' });
  assert.equal(extractCodes('RESI_SPXID06555344638C').noResi, 'SPXID06555344638C');
});

test('inferAssetRole: folder names, keywords, bare-code images and PDFs', () => {
  assert.equal(inferAssetRole('Desain/2612163CG17MSM.png'), 'desain');
  assert.equal(inferAssetRole('2612163CG17MSM.png'), 'desain');
  assert.equal(inferAssetRole('SPXID06555344638C.jpg'), 'desain');
  assert.equal(inferAssetRole('Mockup/2612163CG17MSM.jpg'), 'mockup');
  assert.equal(inferAssetRole('2612163CG17MSM_mockup.png'), 'mockup');
  assert.equal(inferAssetRole('Resi/2612163CG17MSM.pdf'), 'resi');
  assert.equal(inferAssetRole('random-name.pdf'), 'resi');
  assert.equal(inferAssetRole('foto liburan.jpg'), null);
  assert.equal(inferAssetRole('catatan.txt'), null);
});

test('findOrderForPath matches by No. Pesanan or No. Resi in name or folder', () => {
  const a = makeOrder({});
  const b = makeOrder({ id: 'o2', noPesanan: '2612170AAA11BBB', noResi: 'JP1234567890' });
  assert.equal(findOrderForPath([a, b], 'Desain/2612163CG17MSM (1).png')?.id, 'o1');
  assert.equal(findOrderForPath([a, b], 'Desain/SPXID06555344638C.png')?.id, 'o1');
  assert.equal(findOrderForPath([a, b], 'Resi/jp-1234567890.pdf')?.id, 'o2');
  assert.equal(findOrderForPath([a, b], '2612170AAA11BBB/foo.png')?.id, 'o2');
  assert.equal(findOrderForPath([a, b], 'Desain/unknown.png'), undefined);
});

test('canonicalRelativePath is Role/<NoPesanan>.<ext>, falls back to resi', () => {
  assert.equal(canonicalRelativePath(makeOrder({}), 'desain', 'PNG'), 'Desain/2612163CG17MSM.png');
  assert.equal(canonicalRelativePath(makeOrder({ noPesanan: '' }), 'resi', 'pdf'), 'Resi/SPXID06555344638C.pdf');
});

test('dedupeOrders merges orders sharing either code and keeps files', () => {
  const placeholder = makeOrder({
    id: 'p',
    noResi: '',
    penerima: 'Pelanggan Shopee',
    createdAt: '2026-12-16T09:00:00.000Z',
    desainFile: { id: 'file_p_desain', name: 'd.png', mimeType: 'image/png', size: 1, updatedAt: '' },
  });
  const full = makeOrder({
    id: 'f',
    resiFile: { id: 'file_f_resi', name: 'r.pdf', mimeType: 'application/pdf', size: 1, updatedAt: '' },
  });
  const other = makeOrder({ id: 'x', noPesanan: '2612999ZZZ99YYY', noResi: 'JP999999999' });
  const res = dedupeOrders([full, placeholder, other]);
  assert.equal(res.orders.length, 2);
  assert.deepEqual(res.removedIds, ['f']);
  const kept = res.orders.find((o) => o.id === 'p')!;
  assert.equal(kept.noResi, 'SPXID06555344638C');
  assert.equal(kept.penerima, 'Rizma');
  assert.ok(kept.resiFile && kept.desainFile);
  assert.equal(res.idRemap.get('f'), 'p');
});

function cand(path: string, lastModified: number, extra: Partial<SyncCandidate> = {}): SyncCandidate {
  return {
    orderId: 'o1',
    role: 'desain',
    relativePath: path,
    lastModified,
    size: 10,
    unchanged: false,
    canonical: false,
    ...extra,
  };
}

test('pickWinners keeps exactly one file per order and role (newest, then canonical)', () => {
  const { winners, duplicates } = pickWinners([
    cand('Desain/A.png', 100, { canonical: true }),
    cand('Desain/A (1).png', 200),
    cand('Desain/A copy.png', 50),
    cand('Mockup/A.png', 10, { role: 'mockup' }),
    cand('Desain/B.png', 5, { orderId: 'o2' }),
  ]);
  assert.equal(winners.length, 3);
  assert.equal(winners.find((w) => w.orderId === 'o1' && w.role === 'desain')!.relativePath, 'Desain/A (1).png');
  assert.equal(duplicates.length, 2);

  const tie = pickWinners([cand('x/A (1).png', 100), cand('Desain/A.png', 100, { canonical: true })]);
  assert.equal(tie.winners[0].relativePath, 'Desain/A.png');
});

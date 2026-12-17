import test from 'node:test';
import assert from 'node:assert/strict';
import type { OrderRecord } from '../types/order';
import { chunkOrdersForA4, filterAndSortOrders, isOrderComplete } from './orderHelpers';

function makeOrder(overrides: Partial<OrderRecord>): OrderRecord {
  return {
    id: 'id-1',
    noPesanan: '2612163CG17MSM',
    noResi: 'SPXID06555344638C',
    penerima: 'Rizma',
    pengirim: 'Totetales',
    kurir: 'SPX Express',
    produk: 'Tas Lipat Custom Totebag',
    variasi: 'Biru Navy',
    qty: 50,
    berat: '1650 gr',
    batasKirim: '24-12-2026',
    batasKirimIso: '2026-12-24',
    createdAt: '2026-12-16T10:00:00.000Z',
    updatedAt: '2026-12-16T10:00:00.000Z',
    printedResi: false,
    printedDesain: false,
    printedMockup: false,
    catatan: '',
    ...overrides,
  };
}

test('filterAndSortOrders searches by tracking number and sorts by deadline', () => {
  const orders = [
    makeOrder({ id: '1', noPesanan: '2612160001AAA', noResi: 'SPXID111', batasKirimIso: '2026-12-28', penerima: 'Budi' }),
    makeOrder({ id: '2', noPesanan: '2612163CG17MSM', noResi: 'SPXID06555344638C', batasKirimIso: '2026-12-20', penerima: 'Rizma' }),
    makeOrder({ id: '3', noPesanan: '2612160003CCC', noResi: 'SPXID222', batasKirimIso: '2026-12-22', penerima: 'Rizky' }),
  ];

  const byResi = filterAndSortOrders(orders, {
    searchQuery: 'SPXID06555344638C',
    sortBy: 'created_desc',
    completeness: 'all',
  });
  assert.equal(byResi.length, 1);
  assert.equal(byResi[0].penerima, 'Rizma');

  const sortedDeadline = filterAndSortOrders(orders, {
    searchQuery: '',
    sortBy: 'deadline_asc',
    completeness: 'all',
  });
  assert.deepEqual(
    sortedDeadline.map((o) => o.id),
    ['2', '3', '1']
  );
});

test('isOrderComplete and completeness filter work accurately', () => {
  const dummyFile = { id: 'f1', name: 'a.png', mimeType: 'image/png', size: 100, updatedAt: '' };
  const complete = makeOrder({ id: 'c', resiFile: dummyFile, desainFile: dummyFile, mockupFile: dummyFile });
  const missingMockup = makeOrder({ id: 'm', resiFile: dummyFile, desainFile: dummyFile });

  assert.equal(isOrderComplete(complete), true);
  assert.equal(isOrderComplete(missingMockup), false);

  const onlyComplete = filterAndSortOrders([complete, missingMockup], {
    searchQuery: '',
    sortBy: 'created_desc',
    completeness: 'complete',
  });
  assert.deepEqual(onlyComplete.map((o) => o.id), ['c']);
});

test('chunkOrdersForA4 splits orders into 4-slot A4 pages', () => {
  const orders = Array.from({ length: 9 }, (_, i) => makeOrder({ id: `o-${i + 1}` }));
  const pages = chunkOrdersForA4(orders, 4);
  assert.equal(pages.length, 3);
  assert.equal(pages[0].length, 4);
  assert.equal(pages[1].length, 4);
  assert.equal(pages[2].length, 1);
});

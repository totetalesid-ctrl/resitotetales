# TASKS

## Selesai
- [x] Pencocokan resi/desain/mockup via No. Resi/No. Pesanan
- [x] Dedup file dan pesanan, tulis-balik tanpa salinan
- [x] Sinkron otomatis saat buka/fokus, daftar abaikan
- [x] Workflow GitHub Pages, README
- [x] Unit test syncMatcher (14 lulus)

## Pending
- [ ] npm install, lint, vite build
- [ ] Uji manual di Chrome dengan folder nyata
- [ ] Tes integrasi ingest (fake-indexeddb)
- [ ] package-lock.json (opsional)

## Catatan 2026-12-17
- npm install gagal ERESOLVE (esbuild ^0.25 vs peer vite 8 butuh ^0.27/^0.28). Diperbaiki: esbuild ^0.28.0 + .npmrc legacy-peer-deps=true. Belum diverifikasi ulang di mesin pengguna.

## 2026-12-17 - Judul pesanan dari nama file PDF
- `getOrderTitle` (orderHelpers.ts) dipakai di OrderList, OrderInspector, dan pencarian: judul = nama file PDF resi tanpa `.pdf`, cadangan `penerima`.
- Data tersimpan tidak diubah. Label cetak A4 masih memakai `penerima`.

## 2026-12-17 - Edit batas kirim di PDF resi
- `utils/editResiDate.ts`, handler di App.tsx, `ResiDateEditor` di OrderInspector.
- Cadangan file asli: meta `resi_asli_<orderId>` (IndexedDB). Setiap edit diterapkan ke file asli.
- Teks tanggal lama masih ada tersembunyi di PDF (hanya ditutup).

# HANDOFF

> Continue this application from the repository state provided. First inspect the current files and Git status. Read this handoff and PROJECT_STATE.md. Treat the code as authoritative if it differs from these notes. Do not redo completed work without a reason. Run the listed verification commands, then continue with the next action.

## Verifikasi (jalankan dulu)
```
npm install
npm run lint
npx tsx --test src/utils/*.test.ts
npm run build
```
`lint`/`build` belum pernah dijalankan setelah perubahan terakhir. Perbaiki error tipe di App.tsx / komponen bila ada.

## Langkah berikutnya
1. Jalankan perintah di atas, perbaiki error.
2. Uji manual di Chrome (npm run dev): pilih folder berisi Resi/Desain/Mockup, cek pencocokan, salinan "(1)", gabung pesanan, hapus file lalu sinkron ulang.
3. Push ke GitHub, Settings > Pages > Source: GitHub Actions, cek workflow hijau.
4. Opsional: tes integrasi ingestScannedFiles dengan fake-indexeddb.
5. Opsional: buat package-lock.json agar CI memakai npm ci (sekarang bun.lock).

## 2026-12-17 - Judul pesanan dari nama file PDF
- `getOrderTitle` (orderHelpers.ts) dipakai di OrderList, OrderInspector, dan pencarian: judul = nama file PDF resi tanpa `.pdf`, cadangan `penerima`.
- Data tersimpan tidak diubah. Label cetak A4 masih memakai `penerima`.

## 2026-12-17 - Edit batas kirim di PDF resi
- `utils/editResiDate.ts`, handler di App.tsx, `ResiDateEditor` di OrderInspector.
- Cadangan file asli: meta `resi_asli_<orderId>` (IndexedDB). Setiap edit diterapkan ke file asli.
- Teks tanggal lama masih ada tersembunyi di PDF (hanya ditutup).

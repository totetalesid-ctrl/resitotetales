# CHECKPOINTS

## 2026-12-17 - Sinkron resi/desain tanpa duplikat + GitHub Pages
- Tujuan: sinkron folder komputer berdasarkan No. Resi/No. Pesanan, tanpa file ganda, siap GitHub Pages.
- Dibuat: src/utils/syncMatcher.ts, src/utils/syncMatcher.test.ts, .github/workflows/deploy.yml, PROJECT_STATE/CHECKPOINTS/HANDOFF/DECISIONS/TASKS.md
- Diubah: src/services/localFolderService.ts (tulis ulang), src/App.tsx, src/components/LocalFolderPanel.tsx, src/types/order.ts, README.md
- Perintah: `tsx --test src/utils/*.test.ts` -> 14 lulus; `tsc -p <tsconfig sementara>` untuk utils+services -> bersih; esbuild transform App.tsx & LocalFolderPanel.tsx -> sintaks ok.
- Tidak bisa dijalankan: `npm install`, `vite build`, `npm run lint` (jaringan Bash mati). Belum diuji di browser.
- Kondisi: kode lengkap, build belum diverifikasi.
- Langkah berikut: lihat HANDOFF.md.

## 2026-12-17 - Judul pesanan dari nama file PDF
- `getOrderTitle` (orderHelpers.ts) dipakai di OrderList, OrderInspector, dan pencarian: judul = nama file PDF resi tanpa `.pdf`, cadangan `penerima`.
- Data tersimpan tidak diubah. Label cetak A4 masih memakai `penerima`.

## 2026-12-17 - Edit batas kirim di PDF resi
- `utils/editResiDate.ts`, handler di App.tsx, `ResiDateEditor` di OrderInspector.
- Cadangan file asli: meta `resi_asli_<orderId>` (IndexedDB). Setiap edit diterapkan ke file asli.
- Teks tanggal lama masih ada tersembunyi di PDF (hanya ditutup).

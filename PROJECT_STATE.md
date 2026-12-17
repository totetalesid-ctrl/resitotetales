# PROJECT_STATE

Diperbarui: 2026-12-17 (Asia/Jakarta)

## Ringkasan
Totetales Order & Print Studio: React 19 + Vite 8 + Tailwind 4, statis, data di IndexedDB, sinkron ke folder komputer via File System Access API. Siap di-deploy ke GitHub Pages (`base: './'`, workflow Actions).

## Status: sebagian terverifikasi
- Logika pencocokan/dedup (`src/utils/syncMatcher.ts`): **diuji** (14 unit test lulus, `tsx --test`).
- `localFolderService.ts`, `syncMatcher.ts`, `indexedDbService.ts`: lolos typecheck strict (tsc, dengan shim untuk pdfjs worker).
- `App.tsx`, `LocalFolderPanel.tsx`: lolos cek sintaks (esbuild). **Belum** typecheck penuh dan **belum** vite build, karena npm install tidak bisa dijalankan di sesi ini.
- Alur sinkron nyata (File System Access di Chrome, PDF asli): **Belum diverifikasi** di browser.

## Fitur baru
- Cocokkan file ke pesanan lewat No. Resi atau No. Pesanan pada nama file/folder/isi PDF.
- Struktur folder: `Resi/`, `Desain/`, `Mockup/`, nama `<NoPesanan>.<ext>`.
- Tanpa file ganda: 1 file per pesanan per jenis (terbaru menang), salinan "(1)"/"copy" diabaikan, pesanan berkode sama digabung, tulis-balik tidak membuat salinan kedua.
- Sinkron otomatis saat buka halaman dan saat kembali ke tab (jika izin folder masih aktif).
- File yang dihapus di aplikasi tidak muncul lagi (daftar abaikan).
- Deploy: `.github/workflows/deploy.yml`, README diperbarui.

## Berkas utama
src/utils/syncMatcher.ts (+test), src/services/localFolderService.ts, src/App.tsx, src/components/LocalFolderPanel.tsx, src/types/order.ts, .github/workflows/deploy.yml

## 2026-12-17 - Judul pesanan dari nama file PDF
- `getOrderTitle` (orderHelpers.ts) dipakai di OrderList, OrderInspector, dan pencarian: judul = nama file PDF resi tanpa `.pdf`, cadangan `penerima`.
- Data tersimpan tidak diubah. Label cetak A4 masih memakai `penerima`.

## 2026-12-17 - Edit batas kirim di PDF resi
- `utils/editResiDate.ts`, handler di App.tsx, `ResiDateEditor` di OrderInspector.
- Cadangan file asli: meta `resi_asli_<orderId>` (IndexedDB). Setiap edit diterapkan ke file asli.
- Teks tanggal lama masih ada tersembunyi di PDF (hanya ditutup).

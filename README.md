# Totetales Order & Print Studio

Aplikasi statis (React + Vite) untuk mengelola resi Shopee, desain, mockup custom totebag, dan cetak A4 4-in-1.
Data disimpan di browser (IndexedDB) dan bisa disinkronkan dengan folder di komputer.

## Sinkron folder komputer

Pilih folder lewat tab **Folder Lokal** (Chrome/Edge, HTTPS). Aplikasi mencocokkan file ke pesanan lewat **No. Resi atau No. Pesanan di nama file**:

```
Totetales-Orders/
├── orders-index.json          (dibuat aplikasi)
├── Resi/    2612163CG17MSM.pdf
├── Desain/  2612163CG17MSM.png   atau   SPXID06555399120A.png
└── Mockup/  2612163CG17MSM.jpg
```

- Jenis file: folder `Resi/`, `Desain/`, `Mockup/` atau kata kunci di nama; PDF = resi; gambar yang namanya hanya kode = desain.
- PDF resi dibaca isinya (No. Resi, No. Pesanan, penerima), jadi nama PDF bebas.
- Satu pesanan hanya punya satu file per jenis. Salinan seperti `X (1).png` diabaikan, yang terbaru dipakai.
- Pesanan dengan No. Pesanan/No. Resi yang sama digabung menjadi satu.
- File yang ditambah/diganti di aplikasi ditulis ke path yang sama (`Desain/<No>.png`), tidak membuat salinan kedua.
- Sinkron otomatis saat halaman dibuka dan saat kembali ke tab, bila izin folder masih aktif.

## Jalankan lokal

```
npm install
npm run dev
npx tsx --test src/utils/*.test.ts   # unit test
```

## Deploy ke GitHub Pages

1. Push proyek ke repo GitHub, branch `main`.
2. Di repo: **Settings → Pages → Source: GitHub Actions**.
3. Workflow `.github/workflows/deploy.yml` menjalankan test, build, lalu menerbitkan `dist/`.
4. Alamat: `https://<user>.github.io/<repo>/` (Vite memakai `base: './'`, jadi path repo apa pun aman).

Tidak ada API key atau server yang dibutuhkan.

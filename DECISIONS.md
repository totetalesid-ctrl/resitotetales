# DECISIONS

- Kunci pencocokan = No. Pesanan ATAU No. Resi (normalisasi huruf besar, hanya A-Z0-9). Pencarian kode yang sudah dikenal di nama file/folder berlaku untuk format kurir apa pun; regex hanya untuk pesanan baru.
- Jenis file: kata kunci > nama folder (Resi/Desain/Mockup) > PDF=resi > gambar bernama kode saja=desain. Mockup wajib ada petunjuk.
- File ganda: yang terbaru menang, seri: path kanonik, lalu yang sudah tertaut. Aplikasi tidak menghapus file di disk milik pengguna; hanya melaporkan.
- orders-index.json hanya data pelanggan; file selalu dari file nyata di disk (tidak ada referensi hantu).
- Tulis-balik otomatis hanya untuk file yang diubah di aplikasi (pendingWrite), menimpa path yang sama. Tombol "Tulis Semua" menautkan file yang sudah ada, tidak menimpa.
- File/pesanan yang dihapus di aplikasi dicatat (path + waktu ubah) agar tidak muncul lagi; diubah di disk = dihitung lagi.
- Deploy: Actions + bun (ada bun.lock), base './', 404.html salinan index.html. Dependensi tidak diubah.

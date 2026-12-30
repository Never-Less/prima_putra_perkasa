export type ReleaseNoteSection = {
  title: string;
  changes: string[];
};

export type ReleaseNote = {
  id: string;
  version: string;
  date: string;
  title: string;
  summary: string;
  sections: ReleaseNoteSection[];
};

// Urutkan dari rilis terbaru. Tambahkan satu entry pada setiap commit perubahan aplikasi.
export const releaseNotes: ReleaseNote[] = [
  {
    id: "2026-12-30-sales-order-filters",
    version: "2026.12.30",
    date: "2026-12-30",
    title: "Filter Dokumen dan Pengaturan Tabel",
    summary: "Pilih filter dan kolom yang dibutuhkan. Status proses Sales Order kini sama di tabel, form, ekspor, dan dashboard.",
    sections: [
      {
        title: "Sales Order",
        changes: [
          "Filter SO berdasarkan tujuh status proses, rincian barang, syarat pembayaran, Surat Jalan, invoice, dan revisi.",
          "Arsipkan satu atau beberapa SO dengan alasan yang wajib diisi.",
          "Dashboard memuat 10 kartu pertama per status. Gunakan tombol Muat lebih banyak untuk melihat kartu berikutnya.",
        ],
      },
      {
        title: "Tabel dan formulir",
        changes: [
          "Tambahkan atau hapus filter sesuai kebutuhan, simpan kombinasi filter, dan atur urutan serta lebar kolom per akun di browser.",
          "Pilih baris pada halaman aktif untuk diekspor ke CSV sesuai hak akses.",
          "Tambahkan customer atau supplier langsung dari formulir transaksi yang mendukungnya.",
        ],
      },
      {
        title: "Navigasi dan pemuatan data",
        changes: [
          "Menu samping menyembunyikan Dashboard Penjualan, Dashboard Finance, dan Kas & Bank. Halamannya tetap tersedia melalui tautan langsung.",
          "Indikator berputar menandai proses pemuatan. Daftar dan laporan keuangan tahunan menggunakan lebih sedikit permintaan data.",
        ],
      },
    ],
  },
  {
    id: "2026-12-11-outstanding-report-print-layout",
    version: "2026.12.11",
    date: "2026-12-11",
    title: "Tabel Laporan Piutang Lebih Ringkas",
    summary: "Saat laporan dicetak atau disimpan sebagai PDF, tabel bulan berikutnya dapat dimulai di sisa ruang halaman dengan jarak pemisah antarbulan.",
    sections: [
      {
        title: "Laporan Piutang",
        changes: [
          "Sel tabel lebih pendek sehingga lebih banyak baris invoice muat dalam satu halaman. Ukuran teks tetap mengikuti pilihan pratinjau.",
          "Jika tabel berlanjut ke halaman berikutnya, setiap baris invoice tetap utuh dan total bulanan hanya muncul di akhir tabel.",
        ],
      },
    ],
  },
  {
    id: "2026-12-07-export-table-text-size",
    version: "2026.12.07",
    date: "2026-12-07",
    title: "Ukuran Teks Isi Tabel pada Dokumen dan Laporan",
    summary: "Ukuran teks isi tabel kini dapat dipilih saat melihat pratinjau, mencetak dokumen, atau menyimpannya sebagai PDF.",
    sections: [
      {
        title: "Pratinjau dan Cetak",
        changes: [
          "Standar memakai ukuran asli setiap template. Kecil mengurangi ukuran teks sebesar 2 px dan Besar menambahnya sebesar 2 px.",
        ],
      },
      {
        title: "Invoice dan Surat Jalan",
        changes: [
          "Pembagian halaman dihitung ulang saat ukuran teks berubah agar baris barang mendapat ruang sesuai kebutuhan.",
        ],
      },
    ],
  },
  {
    id: "2026-12-07-invoice-print-pagination",
    version: "2026.12.07",
    date: "2026-12-07",
    title: "Perbaikan Pemisahan Halaman Invoice",
    summary: "Nama barang yang terdiri dari beberapa baris tetap terbaca saat dicetak di dekat batas halaman.",
    sections: [
      {
        title: "Export Invoice",
        changes: [
          "Pratinjau dan hasil cetak memakai tata letak yang sama untuk invoice standar dan Meiloon.",
          "Jika ruang tersisa terlalu sempit, baris barang dipindahkan utuh ke halaman berikutnya dengan memperhitungkan ruang untuk ringkasan pembayaran.",
        ],
      },
    ],
  },
  {
    id: "2026-10-19-supplier-address-status",
    version: "2026.10.19",
    date: "2026-10-19",
    title: "Status Kelengkapan Alamat Supplier",
    summary: "Daftar Supplier kini menunjukkan apakah alamat setiap supplier sudah terisi sehingga data yang belum lengkap lebih mudah dikenali.",
    sections: [
      {
        title: "Supplier",
        changes: [
          "Tabel Supplier menampilkan kolom Alamat Terisi dengan indikator Ya atau Tidak berdasarkan alamat yang sudah tersimpan.",
          "Indikator kelengkapan alamat tersedia pada tampilan desktop, kartu mobile, dan pengaturan visibilitas kolom.",
        ],
      },
    ],
  },
  {
    id: "2026-10-02-customer-receivables-export",
    version: "2026.10.02",
    date: "2026-10-02",
    title: "Export Piutang Customer per Tahun",
    summary: "Piutang Customer kini dapat diekspor berdasarkan tahun dan customer dengan pengelompokan bulanan yang lebih mudah dibaca.",
    sections: [
      {
        title: "Export Piutang Customer",
        changes: [
          "Modal export menyediakan pilihan tahun, satu customer, atau semua customer sebelum laporan dibuka.",
          "Laporan menampilkan tanggal invoice, nomor invoice, jumlah, total bulanan, total customer, dan total tahunan.",
          "Pilihan semua customer mengelompokkan laporan berdasarkan customer terlebih dahulu, kemudian berdasarkan bulan.",
          "Toolbar print dan tutup tetap terlihat di atas saat halaman export digulir serta tidak ikut tercetak.",
        ],
      },
      {
        title: "Tampilan Export",
        changes: [
          "Ketebalan font export mengikuti penekanan masing-masing elemen agar judul dan total lebih jelas dibanding isi tabel.",
        ],
      },
    ],
  },
  {
    id: "2026-09-28-sales-order-manual-status",
    version: "2026.09.28",
    date: "2026-09-28",
    title: "Pengaturan Manual Status Sales Order",
    summary: "Status Sales Order kini dapat disesuaikan manual dengan peringatan konfirmasi tanpa menonaktifkan pembaruan status otomatis.",
    sections: [
      {
        title: "Status Sales Order",
        changes: [
          "Form Sales Order menyediakan enam pilihan status proses dari To Deliver hingga Paid.",
          "Perubahan status manual menampilkan peringatan yang menjelaskan status lama, status baru, dan kelanjutan perhitungan otomatis.",
          "Status manual otomatis kembali mengikuti perhitungan sistem ketika data Sales Order, Surat Jalan, Invoice, atau pembayaran berubah.",
        ],
      },
    ],
  },
  {
    id: "2026-09-25-purchase-payment-status-sync",
    version: "2026.09.25",
    date: "2026-09-25",
    title: "Sinkronisasi Status Pembayaran Pembelian",
    summary: "Status Lunas dan Belum Lunas pada laporan keuangan kini selalu mengikuti tanggal bayar yang tercatat pada Pembelian.",
    sections: [
      {
        title: "Pembelian dan Laporan Keuangan",
        changes: [
          "Status pembayaran pada Pembelian, laporan keuangan, dan export menggunakan aturan yang sama berdasarkan jenis transaksi dan tanggal bayar.",
          "Pembelian hutang yang sudah memiliki tanggal bayar tidak lagi ditampilkan atau dihitung sebagai hutang supplier yang belum lunas.",
        ],
      },
    ],
  },
  {
    id: "2026-09-21-financial-report-supplier-payments",
    version: "2026.09.21",
    date: "2026-09-21",
    title: "Pembayaran dan Hutang Supplier pada Laporan Keuangan",
    summary: "Laporan keuangan kini membedakan jenis pembelian dan status pelunasan serta menampilkan pembayaran supplier dan saldo hutang pada akhir periode.",
    sections: [
      {
        title: "Laporan Keuangan",
        changes: [
          "Ringkasan bulanan dan tahunan menampilkan total pembayaran supplier pada periode berjalan serta saldo hutang supplier pada akhir periode.",
          "Pembelian tunai dihitung sebagai pembayaran pada tanggal nota, sedangkan pembayaran hutang mengikuti tanggal bayar yang tercatat.",
          "Perhitungan laba tetap menggunakan seluruh pembelian yang terhubung agar nilai gross profit tidak berubah karena status pembayaran.",
        ],
      },
      {
        title: "Tampilan dan Export",
        changes: [
          "Tabel stock barang membedakan jenis pembelian Tunai atau Hutang dari status pembayaran Lunas atau Belum Lunas.",
          "Print dan Excel laporan keuangan menyertakan ringkasan pembayaran, saldo hutang, jenis pembelian, dan status pembayaran.",
        ],
      },
    ],
  },
  {
    id: "2026-09-21-supplier-debt-and-correction-warning",
    version: "2026.09.21",
    date: "2026-09-21",
    title: "Hutang Supplier dan Peringatan Pembetulan Dokumen",
    summary: "Hutang supplier kini dapat dipantau dari data Pembelian, status pelunasan lebih jelas, dan mode pembetulan dokumen tetap menampilkan peringatan sebelum perubahan dilanjutkan.",
    sections: [
      {
        title: "Hutang Supplier dan Pembelian",
        changes: [
          "Halaman Hutang Supplier menampilkan total hutang, tingkat keterlambatan, filter supplier dan jatuh tempo, serta pengelompokan data berdasarkan supplier atau bulan.",
          "Status pembayaran Pembelian dipisahkan dari jenis transaksi hutang dan otomatis menampilkan Lunas atau Belum Lunas berdasarkan tanggal bayar.",
          "Daftar Pembelian dilengkapi kolom serta filter Status Pembayaran pada tampilan desktop dan mobile.",
        ],
      },
      {
        title: "Pembetulan Dokumen",
        changes: [
          "Sales Order, Surat Jalan, dan Invoice tetap menjalankan validasi relasi saat mode pembetulan data aktif.",
          "Pelanggaran validasi ditampilkan sebagai peringatan dengan pilihan Tetap Lanjutkan, sedangkan mode normal tetap memblokir perubahan yang tidak valid.",
        ],
      },
      {
        title: "Navigasi",
        changes: [
          "Piutang Customer dan Hutang Supplier ditempatkan pada kategori Keuangan, sementara rekap pembayaran dan laporan keuangan dikelompokkan dalam kategori Laporan.",
        ],
      },
    ],
  },
  {
    id: "2026-09-17-mobile-print-purchase-update",
    version: "2026.09.17",
    date: "2026-09-17",
    title: "Penyempurnaan Daftar Mobile, Print, dan Invoice Pembelian",
    summary: "Daftar data lebih ringkas di perangkat mobile, hasil print tidak lagi terpengaruh ukuran layar, dan pilihan Invoice pada Pembelian tetap akurat saat data dimuat.",
    sections: [
      {
        title: "Daftar dan Filter Mobile",
        changes: [
          "Filter pada halaman daftar kini dapat dibuka atau ditutup dan ditampilkan dalam dua kolom pada perangkat mobile.",
          "Teks kartu daftar yang terlalu panjang dipotong dengan tanda elipsis agar tampilan tetap rapi.",
          "Kolom kartu mobile mengikuti kolom desktop, termasuk pengaturan kolom tampil atau tersembunyi dan kelengkapan tanggal dokumen Sales Order.",
        ],
      },
      {
        title: "Print",
        changes: [
          "Navbar, sidebar, dan ruang sidebar tidak lagi ikut tercetak sehingga hasil print konsisten tanpa dipengaruhi breakpoint atau ukuran layar komputer.",
        ],
      },
      {
        title: "Pembelian",
        changes: [
          "Invoice yang sudah tersimpan pada Pembelian tetap dipertahankan ketika daftar pilihan Invoice masih dimuat dan tidak lagi berubah menjadi Stock karena keterlambatan data.",
        ],
      },
    ],
  },
  {
    id: "2026-09-15-document-correction-mode",
    version: "2026.09.15",
    date: "2026-09-15",
    title: "Mode Pembetulan Dokumen dan Tampilan Total Rekap",
    summary: "Pembetulan data Sales Order, Surat Jalan, dan Invoice kini dapat dilakukan sementara tanpa terhalang validasi relasi, serta baris total rekap tagihan lebih mudah dibaca.",
    sections: [
      {
        title: "Pembetulan Data Dokumen",
        changes: [
          "Mode koreksi sementara memungkinkan Sales Order diperbarui meskipun sudah terhubung ke Surat Jalan atau Invoice.",
          "Surat Jalan dan Invoice dapat diperbaiki tanpa terhalang pemeriksaan relasi antar dokumen selama mode koreksi aktif.",
          "Validasi dasar seperti format data, identitas dokumen, dan nomor dokumen ganda tetap dipertahankan.",
        ],
      },
      {
        title: "Rekap Tagihan Pabrik",
        changes: [
          "Warna teks pada baris total pembayaran dan outstanding kini menyesuaikan tema terang, tema gelap, dan hasil print.",
        ],
      },
    ],
  },
  {
    id: "2026-09-04-light-erp-finance-supplier-revision",
    version: "2026.09.04",
    date: "2026-09-04",
    title: "Kas & Bank, Profil Supplier, dan Kontrol Revisi SO",
    summary: "Pencatatan arus kas dibuat lebih nyata dan sederhana, biaya dapat dilacak per Sales Order, profil supplier lebih lengkap, dan revisi SO kini menjaga dokumen terkait tetap aman.",
    sections: [
      {
        title: "Kas, Bank, dan Laporan",
        changes: [
          "Menu Kas & Bank mencatat uang masuk dan keluar berdasarkan kas atau rekening yang digunakan.",
          "Transaksi dapat dikaitkan ke Sales Order, Invoice, Pembelian, supplier, customer, PPN, dan batch kas kecil.",
          "Dashboard Finance memakai transaksi Kas & Bank sebagai sumber cash flow aktual.",
          "Laporan profit aktual per Sales Order membandingkan penjualan sebelum PPN dengan biaya keluar yang dialokasikan ke SO.",
        ],
      },
      {
        title: "Sales Order dan Pengiriman",
        changes: [
          "Perubahan SO yang sudah memiliki Surat Jalan atau Invoice disimpan sebagai revisi dan menampilkan jumlah dokumen yang perlu diperiksa.",
          "Dokumen Surat Jalan dan Invoice lama tidak diubah otomatis ketika SO direvisi.",
          "Jumlah pengiriman divalidasi terhadap sisa barang SO dan SO yang sudah dipakai tidak dapat dihapus langsung.",
        ],
      },
      {
        title: "Supplier",
        changes: [
          "Profil supplier kini memuat alamat, NPWP, PIC, telepon, email, kategori barang, catatan, status aktif, serta link kartu nama, katalog, atau price list.",
        ],
      },
    ],
  },
  {
    id: "2026-09-02-operational-ui-update",
    version: "2026.09.02",
    date: "2026-09-02",
    title: "Pembaruan Operasional dan Tampilan Aplikasi",
    summary: "Tampilan aplikasi, pengelolaan daftar data, monitoring Sales Order dan tagihan, pengaturan pembayaran, serta riwayat dokumen kini lebih lengkap.",
    sections: [
      {
        title: "Tampilan dan Navigasi",
        changes: [
          "Tampilan aplikasi diperbarui dengan gaya ERP yang lebih ringkas dan konsisten di desktop maupun perangkat mobile.",
          "Panel filter kini memiliki padding, label field, dan area tombol Reset serta Terapkan yang lebih rapi dan konsisten seperti aplikasi ERP.",
          "Menu sidebar kini dilengkapi ikon dan dikelompokkan berdasarkan Ringkasan, Penjualan, Pembelian, Keuangan, dan Data Master.",
          "Halaman utama, form, laporan, tombol, notifikasi, dialog konfirmasi, pagination, serta mode gelap dirapikan agar lebih mudah digunakan.",
        ],
      },
      {
        title: "Daftar Data dan Filter",
        changes: [
          "Halaman Customer, Supplier, Surat Jalan, Invoice, Sales Order, Pembelian, dan User menggunakan tampilan daftar yang lebih seragam.",
          "Filter per kolom, pengurutan data, dan pengaturan kolom tampil atau tersembunyi membantu pencarian data lebih cepat.",
          "Filter tabel diterapkan melalui tombol Terapkan Filter atau tombol Enter agar perubahan beberapa field dapat diproses sekaligus.",
          "Pencarian nama barang pada Sales Order, Surat Jalan, dan Invoice juga mencakup spesifikasi atau deskripsi barang.",
          "Daftar Sales Order, Surat Jalan, dan Invoice kini memprioritaskan kolom utama; nomor dokumen dapat langsung dibuka tanpa tombol Pilih Row.",
          "Header daftar dan tombol tambah data dibuat konsisten, termasuk penyempurnaan tampilan loading, pesan status, dan aksi tabel.",
        ],
      },
      {
        title: "Term of Payment",
        changes: [
          "TOP default customer otomatis diterapkan ke Sales Order dan Invoice.",
          "TOP customer existing dan tanggal jatuh tempo Invoice lama dapat diselaraskan melalui migrasi berdasarkan daftar ketentuan pembayaran customer.",
          "Mendukung Net 30, Net 60, Cash Before Delivery, Cash on Delivery, serta DP dan pelunasan bertahap.",
          "Tanggal jatuh tempo tersimpan dan dapat disesuaikan pada setiap dokumen.",
        ],
      },
      {
        title: "Dashboard dan Reminder",
        changes: [
          "Dashboard Penjualan menampilkan omzet, tren bulanan, status pembayaran, customer teratas, dan produk terlaris berdasarkan invoice.",
          "Dashboard Finance khusus admin merangkum kas masuk dan keluar, arus kas bersih, PPN, piutang, hutang pembelian, umur piutang, serta invoice yang segera jatuh tempo.",
          "Daftar tagihan belum dibayar dapat difilter dan dikelompokkan berdasarkan customer atau bulan pembayaran.",
          "Daftar Sales Order dapat difilter untuk melihat SO yang belum memiliki Surat Jalan atau sudah siap dibuatkan Invoice.",
          "Tabel Sales Order menampilkan seluruh Surat Jalan dan Invoice terkait beserta tanggal dan status proses yang sama dengan Dashboard SO.",
          "Tabel Surat Jalan menampilkan apakah pengiriman barang untuk SO terkait masih sebagian atau sudah lengkap.",
          "Nomor SO, Surat Jalan, dan Invoice pada kartu Kanban dapat dibuka langsung ke dokumen masing-masing.",
          "Halaman dokumen Sales Order menampilkan status, seluruh Surat Jalan dan Invoice terkait, serta rincian barang yang belum dikirim atau belum ditagih.",
          "Status Billed dihitung dari total nilai Invoice yang dialokasikan ke masing-masing SO, termasuk gabungan beberapa Invoice dan Invoice yang memuat banyak SO.",
          "Kanban Sales Order tetap menampilkan status dan umur proses tanpa memenuhi kartu dengan rincian barang.",
          "Indikator hijau, kuning, oranye, dan merah memudahkan pemantauan tingkat keterlambatan.",
        ],
      },
      {
        title: "Dokumen dan Cetak",
        changes: [
          "Nomor Sales Order wajib unik dan tidak dapat digunakan kembali pada dokumen baru maupun saat mengubah dokumen.",
          "Nilai Sales Order dihitung dari total harga seluruh barang dan tidak lagi ditimpa oleh grand total Invoice; status billing membandingkan subtotal barang yang setara tanpa PPN.",
          "Tautan dan judul halaman Sales Order kini menggunakan nama Sales Order, termasuk URL baru /salesOrder.",
          "Sales Order dapat dicetak dengan format yang konsisten dengan Invoice.",
          "Catatan bagian bawah hasil cetak menyesuaikan TOP pada Sales Order atau Invoice.",
        ],
      },
      {
        title: "Performa",
        changes: [
          "Dashboard Penjualan dan Finance menggunakan endpoint agregasi khusus agar browser tidak perlu memuat seluruh dokumen untuk menghitung ringkasan.",
          "Dashboard Sales Order memuat data SO, Surat Jalan, Invoice, dan customer melalui satu request terintegrasi.",
          "Query tabel dan relasi dokumen dioptimalkan dengan index serta pemrosesan data secara bulk di backend.",
        ],
      },
      {
        title: "Riwayat Perubahan",
        changes: [
          "Sales Order, Surat Jalan, Invoice, dan Pembelian memiliki log perubahan masing-masing.",
          "Perubahan field dan item menampilkan nilai sebelum dan sesudah beserta pengguna dan waktunya.",
        ],
      },
    ],
  },
];

# Audit dan penerapan alur Finance terhadap GnuCash

Tanggal: 3 Desember 2026. Acuan: GnuCash lokal 5.17, manual resmi v5, serta source engine/register 5.17 yang sebelumnya dibaca. Implementasi ERP ditulis mandiri; DLL tidak dipakai sebagai frontend web.

Perluasan studi seluruh Guide/Manual ada di [baseline kesetaraan lengkap](gnucash-parity/README.md): 156 unit workflow, peta seluruh bab, kontrak implementasi dan skenario pembanding. Status di sana adalah inventaris awal; dokumen ini mencatat implementasi terdahulu dan tidak menyatakan seluruh kemampuan GnuCash sudah tersedia.

## Keputusan pengguna

**“Ya, simpan langsung dan edit dengan riwayat revisi.”** Transaksi manual tidak lagi mewajibkan tahap draf → posting admin. Dokumen bisnis, pembayaran, dan rekonsiliasi memakai alur koreksinya sendiri. Desain web existing dipertahankan.

## 1. Akun → transaksi dua akun atau split → saldo

1. Buka Daftar akun, lalu pilih akun posting.
2. Buka Entri cepat; tanggal wajib, referensi/nomor dan keterangan boleh kosong.
3. Pilih akun lawan, isi salah satu sisi debit/kredit. Akun lawan mendapat nilai sama pada sisi kebalikannya.
4. Di Jurnal umum, pilih Dari (kredit), Ke (debit), dan jumlah. Untuk lebih dari dua akun, gunakan Jurnal baru dan tambah split.
5. Simpan transaksi langsung mencatat seluruh split sebagai posted dalam satu transaksi database. Tidak ada tombol posting kedua untuk entri manual baru.
6. Saldo kedua akun, register, neraca saldo, dan laporan dihitung dari jurnal yang sama. Klik akun lawan untuk mengikuti transfer.
7. Jumlah harus positif, seimbang, minimal dua akun berbeda; akun piutang/utang kontrol harus melalui workflow pihak/invoice.

**Perbedaan UI yang tersisa:** GnuCash mengedit sel register yang sama; web menggunakan entri cepat pada tabel dan editor detail untuk transaksi tersimpan. Web belum meniru semua shortcut Tab/Enter, auto-fill berdasarkan deskripsi, atau mode single/double/transaction-journal GnuCash.

Acuan: [Editing transactions](https://www.gnucash.org/docs/v5/C/gnucash-manual/trans-edit.html).

## 2. Transaksi tersimpan → edit / batal / duplikasi / hapus

1. Buka transaksi manual, pilih Edit transaksi.
2. Editor memuat tanggal, referensi, keterangan, kategori arus kas, dan seluruh split.
3. Simpan mengganti seluruh split sekaligus; tidak ada penghapusan hanya satu sisi debit/kredit.
4. Revision check menolak tab yang datanya sudah berubah. Staf mengedit transaksi miliknya; admin dapat mengedit semua transaksi manual yang memenuhi syarat.
5. Batal editor tidak menulis jurnal; perubahan yang belum disimpan dilindungi dialog navigasi existing.
6. Riwayat revisi menampilkan waktu, aksi, alasan bila ada, dan snapshot sebelum perubahan. Endpoint menampilkan 100 kejadian terakhir per jurnal.
7. Duplikasi meminta tanggal/nomor baru, menyalin jumlah dan memo, membuat ID serta idempotency key baru. Status cleared/reconciled tidak ikut disalin.
8. Hapus mengarsipkan seluruh transaksi dan mengeluarkan semua split dari saldo. Daftar Jurnal terhapus menyediakan Pulihkan. Audit dan source key tetap disimpan.
9. Periode terkunci, jurnal yang dipakai pembayaran/dokumen/template, serta jurnal matched/reconciled ditolak dari editor/penghapusan manual. Koreksi dilakukan melalui workflow terkait terlebih dahulu.
10. Reversal tetap tersedia untuk koreksi dengan jurnal lawan; tanggal reversal tidak boleh mendahului transaksi asli. Transaksi yang telah dibalik tidak bisa diedit/diarsipkan sendirian.

**Perbedaan yang disengaja:** web menyimpan arsip, audit, revision check, kepemilikan staf, dan perlindungan periode. Penghapusan bukan hard delete seperti menghilangkan rekaman tanpa jejak.

Acuan: [Copying transactions](https://www.gnucash.org/docs/v5/C/gnucash-manual/trans-copy.html).

## 3. Invoice / bill → posting → unpost → edit → repost

1. Pilih dokumen ERP, akun kontrol piutang/utang, akun pendapatan/beban/aset, dan akun pajak bila diperlukan.
2. Posting membuat satu jurnal berpasangan dan satu open item dengan pihak, tanggal, jatuh tempo, dan nominal yang sama.
3. Pembayaran tidak berasal dari flag `isPaid` legacy; pencatatan kas dan alokasi Finance menentukan outstanding.
4. Untuk koreksi dokumen, buka detail jurnal → Batalkan posting dokumen → isi alasan.
5. Dokumen yang masih dialokasikan pembayaran atau memiliki nota kredit ditolak. Lepaskan alokasi melalui detail pembayaran terlebih dahulu.
6. Unpost membuat jurnal draft dan open item unposted, sehingga keduanya tidak lagi memengaruhi laporan aktif.
7. Buka dokumen sumber dan edit. Endpoint edit invoice/pembelian menolak dokumen yang masih posted di Finance.
8. Posting kembali membaca ulang sumber, memperbarui seluruh split/snapshot, dan memakai jurnal serta open item yang sama. Tidak membuat invoice atau AR/AP ganda.
9. Sumber dengan riwayat Finance tidak bisa dihapus lewat daftar ERP; gunakan koreksi atau nota kredit.

**Batas tersisa:** pemetaan akun pendapatan/beban saat posting masih per dokumen, belum per baris invoice seperti GnuCash. Nota kredit existing dibatasi sisa tagihan dan belum mempunyai alur unpost/repost sendiri.

Acuan: [Invoices](https://www.gnucash.org/docs/v5/C/gnucash-manual/busnss-ar-invoices1.html).

## 4. Pembayaran sebagian / multi-invoice / uang muka → ubah alokasi → batalkan

1. Pilih pihak, akun kontrol, kas/bank, tanggal dan jumlah.
2. Alokasikan sebagian atau seluruh pembayaran ke satu/beberapa tagihan pihak dan akun kontrol yang sama.
3. Sisa pembayaran menjadi unapplied/uang muka; jumlah kas tetap sebesar pembayaran, bukan sebesar alokasi.
4. Buka nomor pembayaran pada daftar Pembayaran untuk melihat alokasi, termasuk invoice yang telah lunas oleh pembayaran itu.
5. Ubah nominal pembagian atau isi nol untuk melepasnya, tentukan tanggal koreksi dan alasan, lalu Simpan alokasi.
6. Koreksi hanya menambah kejadian alokasi bertanggal; tidak membuat jurnal kas baru. Laporan cutoff sebelum tanggal koreksi mempertahankan alokasi lama.
7. Kredit yang baru tersedia sesudah pembatalan/koreksi di masa depan tidak bisa dipakai untuk alokasi bertanggal lebih awal.
8. Admin dapat Batalkan pembayaran pada tanggal koreksi: buat jurnal pembalik kas + kontrol, nolkan alokasi secara bertanggal, simpan alasan/reversal/revision bersama-sama.
9. Pembayaran yang matched/reconciled perlu dibuka kembali/unmatch dahulu; nota kredit tidak dibatalkan dengan endpoint pembayaran kas.

**Perbedaan tersisa:** web mengoreksi jumlah/pihak/akun kas pembayaran melalui batal + catat ulang. GnuCash memiliki Edit Payment yang menggabungkan lebih banyak koreksi dalam satu dialog. Pengembalian uang muka ke pelanggan/vendor dan pembayaran lintas mata uang belum tersedia.

## 5. Transaksi bank existing → Jadikan pembayaran

1. Buka transaksi manual posted dua akun yang mempunyai tepat satu split bank/kas.
2. Pilih Jadikan pembayaran; arah bank menentukan penerimaan pelanggan atau pembayaran pemasok.
3. Pilih pihak dan akun kontrol sesuai jenisnya, lalu isi alasan.
4. Sistem memakai jurnal yang sama, mempertahankan jumlah, tanggal, posisi split bank, serta metadata cleared. Hanya akun lawan diganti ke kontrol AR/AP.
5. Satu payment record dibuat, tanpa mutasi bank kedua. Buka pembayaran untuk mengalokasikan ke invoice.
6. Bank match existing tetap menunjuk lineIndex yang sama. Transaksi reconciled ditolak sampai rekonsiliasi dikoreksi.

**Batas tersisa:** penetapan ini dibatasi transaksi manual dua akun. Transaksi multi-split/biaya bank gabungan belum dapat diubah menjadi pembayaran lewat dialog ini. Pemilihan invoice dilakukan sesudah penetapan, bukan di dialog yang sama.

Acuan: [Processing payments / Assign as payment](https://www.gnucash.org/docs/v5/C/gnucash-manual/busnss-ar-payment.html).

## 6. Bank import → cocokkan / catat → rekonsiliasi

1. Pilih metode impor, akun, periode, dan saldo akhir. Saldo awal diambil dari rekonsiliasi sebelumnya, atau nol untuk yang pertama. Bila CSV pertama dimulai setelah saldo awal bank, selesaikan rekonsiliasi manual periode sebelumnya untuk transaksi saldo awal itu dahulu. Paste CSV normalisasi `date,reference,description,amount`.
2. Periksa impor menampilkan seluruh baris, selisih total, dan jumlah duplikat yang sudah tersimpan. Pratinjau tidak menulis database.
3. Simpan baru aktif bila pratinjau sesuai input terbaru, total seimbang, dan tidak ada duplikat tersimpan. Backend tetap memvalidasi ulang serta unique fingerprint saat menyimpan.
4. Setiap baris menawarkan jurnal existing dengan akun/arah/jumlah sama yang belum dipakai statement lain.
5. Jika belum tercatat, pilih akun lawan di kelompok Catat transaksi baru. Jumlah dan tanggal diturunkan dari baris bank; satu jurnal seimbang dibuat dan langsung matched secara atomik.
6. Match tidak membuat kas baru. Satu split jurnal hanya bisa dimiliki satu baris statement.
7. Seluruh baris harus matched, saldo awal + mutasi terpilih = saldo akhir rekening koran, dan statement import sendiri harus seimbang.
8. Mutasi buku yang belum muncul di bank tetap outstanding. Selisih ledger vs bank tidak lagi otomatis memblokir rekonsiliasi.
9. Draf yang salah dapat dibatalkan dengan alasan. Statement dan pencocokan dilepas; jurnal tetap tersimpan. Snapshot baris impor masuk audit sehingga dapat ditelusuri saat impor ulang.

**Batas tersisa:** belum ada wizard mapping kolom CSV bank, OFX/QFX/QIF, impor transaksi multi-split, atau matching heuristik/batch seperti GnuCash. Format normalisasi wajib, maksimum 500 baris per impor. Jangan menyebutnya importer GnuCash lengkap.

Acuan: [Importing transactions](https://www.gnucash.org/docs/v5/C/gnucash-manual/trans-import.html).

## 7. Rekonsiliasi manual → simpan pilihan → selesai → buka kembali

1. Pilih Rekonsiliasi manual. Saldo awal berasal dari penutupan rekonsiliasi sebelumnya; untuk rekonsiliasi pertama dimulai nol.
2. Masukkan saldo akhir rekening koran dan periode. Transaksi outstanding dari sebelum awal periode tetap tersedia sampai tanggal akhir.
3. Pada detail, pilih transaksi yang sudah muncul di bank. Saldo terpilih dan selisih dihitung tepat sampai sen.
4. Simpan pilihan mempertahankan draft sehingga pekerjaan bisa dilanjutkan; kemudian Selesaikan rekonsiliasi saat selisih nol.
5. Kolom R register: n belum cleared, c cleared, y reconciled. Klik n/c untuk mengubah status yang belum matched; y tidak dapat diubah langsung.
6. Status c pada split yang jumlah/akun/tanggalnya tetap sama dipertahankan saat hanya keterangan transaksi direvisi.
7. Periode statement harus berurutan; draft sebelumnya diselesaikan dahulu. Overlap dan posting bank ke periode yang telah direkonsiliasi ditolak.
8. Admin dapat membuka kembali rekonsiliasi terakhir dengan alasan. y kembali c, pilihan tetap ada, saldo buku tidak berubah.
9. Rekonsiliasi yang lebih lama tidak bisa dibuka sebelum rekonsiliasi setelahnya dikoreksi.

**Perbedaan tersisa:** GnuCash dapat memberi konfirmasi untuk perubahan transaksi reconciled; web mewajibkan reopen/unmatch terlebih dahulu. Saldo awal rekonsiliasi manual tidak diisi bebas. Tidak ada auto-adjustment journal untuk menyembunyikan selisih.

Acuan: [Reconciling accounts](https://www.gnucash.org/docs/v5/C/gnucash-manual/acct-reconcile.html).

## 8. Jadwal rutin → review occurrence → catat → edit/nonaktifkan

1. Buat jadwal dari jurnal manual sebagai snapshot split.
2. Pilih frekuensi harian/mingguan/bulanan/tahunan, interval, tanggal mulai dan akhir.
3. Tanggal berpatokan pada anchor asli: 31 Januari tidak bergeser permanen ke tanggal 28 setelah Februari; 29 Februari kembali tanggal 29 pada tahun kabisat.
4. Planning menampilkan occurrence per periode. Catat transaksi memasukkannya langsung ke saldo, tetap melalui validasi akun/periode.
5. Source key `schedule:id:date` mencegah tanggal yang sama dibuat dua kali, termasuk bila jadwal diedit.
6. Edit jadwal mengubah nama/frekuensi/interval/rentang/aktif. Transaksi yang sudah dibuat tidak ditimpa.

**Batas tersisa:** belum ada formula jumlah variabel, reminder sebelum jatuh tempo, auto-create saat login/startup, atau editor split template tersendiri. Pencatatan occurrence tetap dipicu pengguna dari Planning.

Acuan: [Scheduled transaction editor](https://www.gnucash.org/docs/v5/C/gnucash-manual/sched-editor.html).

## 9. Laporan pihak → saldo awal / mutasi / saldo akhir

1. Klik nama pelanggan/pemasok pada tagihan atau pembayaran.
2. Laporan mengikuti periode daftar: saldo awal sebelum `from`, mutasi selama periode, saldo akhir sampai `to`.
3. Jurnal dokumen, pembayaran, nota kredit, dan reversal pembayaran dihubungkan ke akun kontrol pihak.
4. Reallocation tidak mengubah total statement pihak karena tidak ada kas/kontrol baru; pembatalan muncul pada tanggal jurnal pembalik.
5. Klik referensi membuka jurnal; Ekspor CSV mempertahankan nilai desimal dan proteksi formula injection existing.

**Batas tersisa:** belum ada PDF invoice/customer statement, laporan pajak/e-faktur, buku besar per mata uang, atau reporting customization seluas GnuCash.

## 10. Batas modul dibanding GnuCash penuh

Masih khusus satu entitas IDR. Belum ada FX/trading accounts, saham/sekuritas/lots/price database, attachment/document-link workflow, seluruh variasi laporan GnuCash, dan tool Close Book pemindahan akun nominal ke ekuitas. GnuCash sendiri tidak mewajibkan Close Book setiap akhir tahun; jangan menambahkan jurnal penutup otomatis hanya agar laporan tampak sama. Flag paid pada dokumen ERP lama belum menjadi sumber ledger Finance; integrasi status legacy adalah pekerjaan terpisah.

## Validasi dan batas bukti

- Backend: 126 test total, 125 lulus, 1 dilewati. Tes integrasi rollback/concurrency MongoDB membutuhkan `FINANCE_TEST_MONGODB_URI` untuk replica-set database khusus berakhiran `_finance_test`; database pengguna tidak dipakai sebagai pengganti.
- Frontend: 7 test lulus, mencakup uang tepat, URL state, i18n termasuk komponen baru, hapus/pulihkan tanpa native prompt, dan focus trap dialog.
- Skenario service: simpan/edit/duplikasi/arsip/pulihkan; kepemilikan/period lock/match; unpost/repost; alokasi historis/kredit masa depan; cancel pembayaran; Assign as payment dengan bank di split indeks kedua; outstanding rekonsiliasi; reopen; catat mutasi impor sekali; frekuensi/leap year; discard draft; statement cutoff/reversal.
- Tes HTTP nyata pada localhost memakai model/transaction mock: Bearer, Origin, viewer/staff/admin, simpan langsung oleh staf, edit milik sendiri, stale revision, dan arsip.
- Semua mutasi produksi tetap memakai transaksi MongoDB + workflow lock existing. Tes mock tidak membuktikan rollback database nyata; tes integrasi yang dilewati tetap dicatat sebagai keterbatasan.
- Tidak ada migration, jurnal contoh, pembayaran, atau perubahan saldo pada buku pengguna selama pengujian.

- Build produksi Next.js beserta pemeriksaan TypeScript berhasil; server lokal frontend port 3000 dan backend port 5000 dijalankan untuk pengguna.
- Browser memverifikasi form Jurnal baru (referensi/keterangan opsional, tombol Simpan transaksi), entri cepat langsung, dialog arsip dengan alasan, riwayat pada transaksi existing, pilihan rekonsiliasi manual/impor, dan tombol pratinjau yang mengunci Simpan sebelum validasi.
- Pembatalan form yang diubah memunculkan dialog Perubahan Belum Disimpan dan membuang perubahan setelah Keluar dari Form. Dialog hapus dibatalkan; tidak ada aksi posting/edit/hapus/alokasi/rekonsiliasi pada data nyata. Console browser tidak mencatat error selama pemeriksaan tersebut.


## Perbaikan navigasi halaman — 3 Desember 2026

Laporan pengguna: Daftar akun, Anggaran & rutin, dan Pengaturan kembali ke Jurnal & buku besar. Masalah direproduksi pada dropdown navigasi Finance: pilihan berubah kembali ke tab sebelumnya dan URL tidak berpindah.

Handler sebelumnya memperbarui state menu sebelum membaca nilai select. Pada controlled select, pembaruan itu dapat memulihkan nilai DOM ke tab lama sebelum URL dibentuk. Handler kini mengambil URL tujuan dari `event.currentTarget.value` terlebih dahulu, baru memperbarui state dan melakukan navigasi.

### Pemeriksaan terhadap GnuCash lokal

Jendela instalasi `C:\Program Files (x86)\gnucash` memperlihatkan tab Accounts terpisah dari Checking Account dan Savings Account. Resource GTK lokal juga memisahkan editor Scheduled Transaction dari Preferences/Accounts/Register Defaults. Web mempertahankan pemisahan tujuan: menu Daftar akun membuka pohon akun; hanya klik nama akun yang membuka register akun terpilih. Anggaran/rutin dan Pengaturan tidak membuka register jurnal umum.

Perbandingan ini menyamakan pemisahan alur halaman, bukan klaim seluruh pengaturan web identik dengan preferensi desktop GnuCash; kontrol akses, pajak, dan periode ERP tetap merupakan pengaturan Finance web.

### Validasi navigasi

- Tes regresi baru mensimulasikan pemulihan controlled select dan memeriksa kesembilan tujuan sebelum state menu diperbarui. Total frontend sekarang 8 tes, seluruhnya lulus; build produksi dan TypeScript lulus.
- Browser desktop: Daftar akun → pohon akun, Anggaran & rutin → tabel anggaran/jadwal, Pengaturan → kontrol periode/pajak/akses/audit.
- Browser tampilan ponsel: kesembilan menu menghasilkan URL tab, heading, serta pilihan aktif yang sesuai.
- Browser Back/Forward antara Bank & kas dan Laporan mempertahankan tujuan yang benar.
- Daftar akun → Kas menghasilkan register `1110 · Kas` dengan `accountId` yang tepat. Memilih Daftar akun lagi menghapus scope register. Reload tetap pada Daftar akun.
- Tidak ada console error saat validasi final. Tidak ada jurnal, saldo, jadwal, atau pengaturan yang dimutasi. Ukuran viewport uji dikembalikan ke ukuran awal.

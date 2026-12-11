# Skenario pembanding dengan hasil angka dan state

Semua kasus di dokumen ini adalah **spesifikasi belum dijalankan**, kecuali disebut sebagai bukti baseline dalam audit sebelumnya. Jalankan pasangan kasus di buku latihan GnuCash 5.17 dan database Finance uji terpisah. Gunakan data fiktif, bukan buku Prima Putra Perkasa. Catat hasil desktop, hasil web, versi, dan selisih; jangan mengubah hasil expected hanya agar test hijau.

## Aturan umum pengujian

Untuk setiap kasus mutasi: catat saldo dan relasi sebelum; lakukan aksi sampai simpan; reload dan buka dari akun/arah lain; cek semua split, party/open item/lot, R state, history dan laporan cutoff. Jalankan juga Cancel, input invalid, double click/retry, tab revisi basi, lock/reconciled dan gangguan sesudah sebagian operasi. Satu kegagalan tidak boleh meninggalkan sebagian jurnal/dokumen. Untuk operasi display/report, bandingkan data sebelum/sesudah agar tidak ada mutasi tersembunyi.

## Buku dan akun

### G01 — buku terpisah dan salinan (BOOK-01/02/03)

Buku A dan B masing-masing mempunyai akun berkode 1120. Saldo awal A=1.000,00 dan B=250,00. Pindah buku lalu kembali: A tetap 1.000,00; B tetap 250,00; tidak ada pencarian/report/payment dari buku lain. Save As ke C mempertahankan isi salinan tanpa mengubah identitas/riwayat A. Gunakan role yang hanya diberi A untuk memeriksa isolasi API B.

### G02 — akun + opening balance atomik (ACCT-03)

Buat akun Bank Uji dengan tanggal D dan opening 1.000,59, lawan Opening Balances. Sesudah satu simpan harus ada satu account dan satu jurnal: debit bank=1.000,59, kredit equity=1.000,59. Batal dialog tidak membuat salah satu objek. Retry tidak membuat akun/jurnal ganda. Nilai `.59` wajib tetap setelah migrasi dan export/import.

### G03 — Hidden, Placeholder, nonaktif (ACCT-07/08)

Hidden: akun lenyap dari pohon biasa tetapi masih di transfer picker; Show Hidden memunculkannya. Placeholder: tidak menerima split baru dan tidak ditawarkan di picker, tetapi anaknya tetap dapat dipilih. isActive web adalah kebijakan tambahan; tidak boleh dipakai sebagai sinonim Hidden. Uji toggle pada akun berisi transaksi dan pada parent/anak.

### G04 — reparent dan renumber (ACCT-05/06)

Parent A memiliki anak X dengan saldo 200,00; parent B=0. Pindahkan X ke B: saldo langsung X tetap 200,00, rollup A berkurang 200,00 dan B bertambah 200,00. ID jurnal tidak berubah. Parent ke descendant sendiri harus ditolak. Renumber preview menolak tabrakan sebelum perubahan apa pun.

### G05 — hapus akun berelasi (ACCT-11)

Uji setiap pilihan dialog 5.17 pada buku latihan: akun kosong, akun dengan split, parent dengan anak, dan akun yang dipakai jadwal. Rekam opsi pemindahan dan repair yang benar-benar tersedia. Web harus menawarkan hasil setara dengan preview relasi; tidak boleh menghilangkan satu split lalu menyebut ledger seimbang. Arsip/audit ERP boleh dipertahankan, tetapi hasil finansialnya harus jelas.

## Input, edit dan koreksi register

### G06 — keyboard dan auto-fill (REG-02/06/07/08)

Gunakan transaksi fiktif lama dengan description Supplies, akun lawan Expense, amount 25,00. Pada baris kosong: isi tanggal → Num → description dengan Tab; cek saran dan fokus berikutnya. Ulangi dengan klik mouse pada description untuk membandingkan auto-fill. Enter dan Tab diuji dari setiap kolom dan dari split kosong. Num plus/minus harus memakai konteks akun yang benar.

### G07 — incomplete entry dan Imbalance (REG-11)

Input debit Bank=100,00 tanpa akun/jumlah lawan. GnuCash-compatible commit menyimpan offset ke Imbalance mata uang terkait, sehingga total value debit=credit dan saldo Imbalance terlihat. Perbaiki dengan memilih Expense lawan yang benar: split Imbalance hilang/nol sesuai engine, bank tetap 100,00. Cancel tidak membuat jurnal atau akun Imbalance. Jangan menyamakan akun Imbalance dengan membolehkan jurnal tidak seimbang.

### G08 — multi-split dari dua register (REG-10/12)

Simpan debit Bank=800,00, debit Fee=200,00, kredit Capital=1.000,00. Buka dari Bank, Fee, Capital: satu journal ID, jumlah/sisi masing-masing benar, semua split tersedia. Edit Fee menjadi150 dan Bank850, credit tetap1.000: saldo ketiga akun direvisi sekaligus. Tab stale tetap memuat revisi sebelumnya dan ditolak saat simpan.

### G09 — cancel editor/tab (REG-02/03)

Buka akun A dan B sebagai dua register. Ubah description dan split A tanpa simpan, pindah/tutup sesuai kebijakan konfirmasi yang diamati, pilih Cancel/Leave/Stay masing-masing. Tidak ada perubahan ledger sebelum commit. Filter, sort, scroll dan posisi baris B tidak ikut berubah. Reload tidak boleh diam-diam mem-post buffer tidak tersimpan.

### G10 — void/unvoid (REG-15)

Original debit Bank100 / kredit Equity100. Void dengan alasan membuat dampak ledger nol sambil menyimpan original header/split untuk unvoid. Status v berlaku pada seluruh transaksi. Unvoid memulihkan 100/100 tepat satu kali. Bandingkan daftar/filter laporan non-void/void/both. Arsip dan reversal tidak boleh digunakan untuk mengklaim kasus ini selesai.

### G11 — duplicate dan clipboard (REG-17)

Duplicate transaksi cleared pada tanggal baru: ID baru, tanggal/Num sesuai dialog, memo/akun/value tersalin, status reconcile baru n. Copy/paste menggunakan tanggal blank row; duplicate menggunakan pilihan dialog. Cut tidak boleh meninggalkan setengah split, dan clipboard tidak boleh membawa source ID invoice/payment sebagai dokumen baru tanpa workflow bisnisnya.

### G12 — reversal dan laporan tanggal (REG-16)

Original D1 Bank+100/Equity+100; reversal D2 Bank-100/Equity-100. Laporan D1 tetap100; sesudah D2 nol. Uji tanggal default desktop serta hubungan original/reversal web. Catat aturan web yang lebih ketat secara eksplisit, bukan menyebutnya behavior desktop.

### G13 — asosiasi dokumen (REG-21)

Lampirkan file kuitansi latihan; buka lewat icon paperclip. Ganti dengan URL HTTPS latihan; icon menjadi link. Cancel penggantian mempertahankan asosiasi lama. Remove menghapus asosiasi, tidak menghapus jurnal atau file sumber. File lokal desktop harus dipadankan dengan upload/attachment web terotorisasi, bukan `file://` yang tidak dapat diakses browser lain.

## Rekonsiliasi dan import

### G14 — outstanding yang sah (REC-03)

Ledger bank: deposit100 dan withdrawal30; saldo buku70. Rekening koran hanya deposit100. Starting0, ending100; pilih deposit saja: selisih0, boleh selesai, withdrawal30 tetap n/c sesuai kondisi awal. Ledger tetap70. Tidak boleh membuat jurnal penyesuaian30 hanya untuk menyamakan saldo buku.

### G15 — starting balance dan postpone (REC-04/05)

Rekonsiliasi pertama berawal0. Selesaikan selected100 → ending100. Mulai periode selanjutnya: opening100 tidak bebas diubah. Pilih satu transaksi, Postpone, buka lagi, cek pilihan dan status belum y. Cancel/Discard draft tidak menghapus ledger. Uji outstanding periode lama ikut tersedia.

### G16 — credit card dan bunga (REC-07/08)

Charge200, refund50, interest10 → kewajiban160. Rekonsiliasi statement160 dalam register kartu, lalu opsi payment160 menghasilkan debit liability160 dan kredit Bank160. Saldo kartu menjadi0. Cancel payment prompt tidak boleh membatalkan rekonsiliasi yang sudah selesai atau mencatat bank tanpa persetujuan simpan.

### G17 — CSV mapping dan atomicity (IO-02/03)

CSV latihan memiliki format tanggal dd/mm/yyyy, pemisah titik-koma, debit/credit terpisah dan angka lokal. Map kolom, simpan preset, preview 3 transaksi termasuk satu multi-split. Satu row salah membuat transaksi terkait invalid sebelum commit. Cancel tidak menulis apa pun. Import ulang mendeteksi duplikat sesuai identitas/data sumber, bukan otomatis menggandakan.

### G18 — OFX/QFX matcher (IO-04/07)

Dua FITID berbeda dengan nominal sama adalah dua mutasi. FITID sama pada akun yang sama harus idempotent walaupun deskripsi bank berubah. Cocokkan mutasi ke jurnal existing tanpa bank split kedua; pilih New untuk fee yang belum dibukukan; pilih Skip tidak menulis. Data imported currency/account harus tervalidasi.

### G19 — business import grouping (IO-11)

File berisi invoice I1 dengan 2 item dan I2 dengan3 item. Salah satu account pada item I1 invalid: seluruh I1 gagal, I2 boleh diproses sesuai hasil review. Header diambil dari baris yang ditentukan format. Existing posted invoice tidak boleh ditambah baris. Angka statistik success/fail/reason harus sesuai dokumen, bukan hanya jumlah row.

## Dokumen bisnis dan settlement

### G20 — item account, tax dan discount (BIZ-04/05)

Invoice berisi item A ke Income A=1.000,00 dan tax10%=100,00; item B non-taxable ke Income B=200,00. Posting: AR1.300,00, Income A1.000,00, Income B200,00, Tax payable100,00. Uji discount sebelum/sesudah pajak dan tax-included secara terpisah dengan expected rounding tertulis. Tidak boleh digabung ke satu akun counter tanpa pilihan pengguna.

### G21 — partial, overpayment, reallocation (BIZ-09/10/11)

Invoice1=1.000, invoice2=500. Receipt1=600 → outstanding invoice1=400. Receipt2=1.100 dialokasikan400+500 → credit tersisa200. Pindahkan alokasi Receipt1 ke invoice lain sesuai sisa yang sah: jumlah journal bank tidak bertambah dan cutoff sebelum tanggal koreksi tetap sesuai. Pembatalan receipt membuat satu journal pembalik dan melepas alokasi pada tanggal efektifnya.

### G22 — Assign as Payment (BIZ-12)

Bank entry existing Bank debit600 / Suspense credit600; bank berada pada split index1 dalam satu varian. Assign ke customer/invoice600: journal ID dan posisi/cleared metadata bank dipertahankan, counter berubah ke AR. Hanya satu mutasi Bank600 dan satu payment. Uji multi-split dan refund direction sesuai dialog desktop sebelum membatasi/mengimplementasikannya di web.

### G23 — credit note dan refund (BIZ-08/14)

Invoice1.000 telah dibayar penuh; credit note200 menghasilkan kredit pihak200. Refund kas200: debit AR200, kredit Bank200 dan kredit pihak selesai; bukan invoice outstanding negatif tanpa dokumen settlement. Mirror kasus vendor. Uji unpost/edit/repost nota kredit dan hubungan invoice/lot sebelum dan sesudah refund.

### G24 — bad debt tanpa kas fiktif (BIZ-15)

Invoice100 tidak dibayar. Write-off100: debit Bad debt expense100, kredit AR100; invoice outstanding0, kas tidak berubah. Laporan pihak menampilkan sumber pelunasan yang benar. Jangan mencatat receipt ke bank lalu meninggalkan bank movement palsu. Pembatalan write-off memulihkan outstanding dengan koreksi yang terlacak.

### G25 — employee voucher dan chargeback (EMP-01/02/03)

Employee membayar travel100 dan meal50 yang billable ke Customer C/Job J. Post voucher AP employee150; reimburse150 menutup utang employee dan menurunkan bank150. Generate invoice chargeback menurut line yang dipilih; retry tidak menagih item dua kali. Employee login role tidak menggantikan master employee keuangan.

### G26 — unpost/repost dengan relasi (BIZ-07)

Post invoice100, terima40, lalu unpost/edit/repost menjadi120. Rekam terlebih dahulu cara desktop menangani alokasi/lot yang ada. Pada web bank tetap40, tidak ada journal kas baru, item/journal source tidak diduplikasi dan outstanding hasil akhir80 bila pembayaran kembali teralokasi40. Cancel atau failure pada salah satu langkah tidak boleh merusak hubungan pembayaran.

## Jadwal dan budget

### G27 — anchor dan occurrence states (SCHED-02/03/06)

Bulanan31 Januari menghasilkan28/29 Februari lalu31 Maret; tahunan29 Februari kembali29 pada tahun kabisat. Pilih Never End/End Date/Count sesuai desktop. Ignore satu occurrence dan Postpone occurrence lain; yang postponed dibuat dengan original scheduled date saat diproses. Uji batas jumlah occurrence terhadap ignored/postponed pada desktop, jangan mengasumsikan hitungannya.

### G28 — template formula dan Since Last Run (SCHED-04/05/07)

Template memakai variabel nominal, akun fee dan jadwal. Reminder menampilkan occurrence sebelum tanggal; To-create hanya commit saat proses disetujui, Ignore tidak membuat jurnal, Cancel tidak membuat jurnal. Double run untuk tanggal yang sama tidak menggandakan. Formula salah/variabel belum diisi harus tampil sebagai kondisi yang perlu diperbaiki, bukan dievaluasi sebagai kode program bebas.

### G29 — budget beberapa periode (BUD-01/02/03/04/05/06)

Budget A Jan=100, Feb=200 dan Budget B Jan=300 pada akun sama harus tetap terpisah. Tambahkan asset/liability budget, bukan hanya income/expense. Estimate dari actual periode latihan menghasilkan nilai yang dapat ditinjau sebelum Apply. Edit notes/all-periods tidak membuat jurnal. Report memilih budget yang benar dan variance tidak memakai budget default lain secara diam-diam.

## FX, saham dan aset

### G30 — quantity berbeda dari value (FX-01/02/03/05)

Transfer100 USD menjadi90 EUR, transaction currency USD. Split USD amount=-100/value=-100; split EUR amount=90/value=100. Nilai transaksi seimbang tanpa menyamakan100 dengan90. Bila trading diaktifkan, periksa juga keseimbangan quantity per commodity beserta trading splits yang dihasilkan. Report asli akun EUR tetap90; nilai report USD bergantung quote yang dipilih.

### G31 — price source dan missing quote (FX-04/06)

Akun USD1.000 dan EUR100; quote EUR/USD1,10 pada cutoff → valuasi total USD1.110. Ubah source/date ke quote berbeda dan pastikan historical report memakai opsi yang diminta. Missing quote dilaporkan sebagai belum dapat dinilai, tidak diam-diam nol atau rate1. Mengubah quote tidak menulis ulang journal quantity.

### G32 — buy, sell, fee dan lot basis (SEC-02/03/07/08)

Beli10 shares @20, fee2 dikapitalisasi: quantity10, basis202, Bank-202. Jual4 @30 dengan fee1 dibebankan: cash119, fee expense1; basis terjual80,80, gain sebelum fee39,20, basis tersisa121,20 dan quantity6. Cek pemisahan gain zero-quantity split versus sale quantity sesuai lot engine, dan ulangi scrub tanpa gain journal ganda.

### G33 — dividend, return of capital, split (SEC-04/05/06)

Dividend30 direinvestasikan pada harga30: dividend income30, purchase1 share/basis30, net bank0 setelah kedua transaksi. Return capital20 tidak mengubah jumlah shares dan menurunkan basis20. Stock split2:1 menggandakan quantity tanpa menggandakan basis. Cash in lieu diuji sebagai sale/cover terpisah; historical quote tidak ditimpa sembarangan.

### G34 — loan calculator dan mortgage (LOAN-01/02)

Contoh Guide: PV100.000, nominal rate4%/tahun,360 pembayaran bulanan akhir periode, compounding bulanan, FV0 → PMT sekitar-477,42. Selesaikan juga parameter n/rate/PV/FV dengan empat input lainnya. Edge case rate0, PV1.200,n12 → PMT-100. Jadwal principal/interest/escrow memakai rounding akhir yang tidak meninggalkan sisa fiktif.

### G35 — payroll dan depreciation manual (EMP-04, LOAN-06)

Payroll hasil hitung luar: salary expense1.000, net Bank800, tax liability200; saat bayar pajak, liability turun200 dan Bank turun200 tanpa expense salary kedua. Depresiasi asset1.500, masa5 tahun, linear300/tahun: expense+300 dan contra-asset-300 per periode; cost awal tetap terpisah. Tidak ada janji menghitung pajak payroll/depresiasi otomatis karena Guide tidak menyediakannya sebagai engine terintegrasi.

## Reports, tools dan recovery

### G36 — laporan cutoff, void dan closing (RPT-01/03/09, TOOLS-02)

Income200/Expense50 menghasilkan profit150. Saved report dengan tanggal relatif tetap menghitung ulang periode yang diminta ketika dibuka. Closing ke equity mengosongkan akun nominal sesuai currency, tetapi harus dipisahkan dari period lock. Report harus mendokumentasikan pilihan include/exclude closing dan void, bukan mengubah history tanpa filter yang jelas.

### G37 — backup/restore dan migrasi IDR (BOOK-06/10)

Snapshot memuat jurnal aktif/arsip/reversal/void, mata uang/quotes, open items, allocation events, statements/R, schedules, budget, settings dan audit. Restore pada buku latihan dibandingkan dengan checksum entitas dan trial balance setiap cutoff. IDR1.000,59 wajib tetap1.000,59. Jangan menganggap audit saja cukup untuk restore seluruh business document.

### G38 — cetak cek dan PDF (REG-22, RPT-12)

Pilih satu transaksi lalu beberapa hasil Find; ubah posisi cek, tanggal, payee, angka/terbilang, memo/splits, rotasi dan units. Preview di kertas/PDF latihan; tidak mengirim order bank. Print invoice/statement memakai logo/stylesheet yang dipilih tanpa menulis journal atau menandai pembayaran secara otomatis.

### G39 — koneksi bank dan quote (TOOLS-03/04, FX-08)

Gunakan sandbox provider atau response fixture: autentikasi gagal, timeout, rate limit, missing quote, retry dan order pending/rejected/settled. Fetch balance tidak membuat jurnal, fetch transactions melalui matcher, issue order berbeda dari bookkeeping transfer. Uji nyata pengiriman uang berada di luar riset ini dan membutuhkan koneksi serta otorisasi transaksi yang spesifik.

### G40 — repair dan integrity report (TOOLS-01)

Buku latihan memuat orphan account, missing quote, invalid lot link, dan transaksi incomplete yang diketahui. Scan harus mengklasifikasikan masalah; preview menjelaskan perubahan tiap objek. Apply hanya perubahan yang ditinjau; Cancel tidak menulis. Sesudah repair, cek keseimbangan value/commodity, relasi dokumen/lot, historical reports dan audit sebelum menandai selesai.

# Matriks cakupan workflow GnuCash → Finance web

Tanggal acuan: 3 Desember 2026. Target instalasi lokal: 5.17. Status berasal dari inspeksi dokumen dan kode; `available` tidak berarti seluruh varian sudah diuji setara desktop.

156 unit workflow pada 15 kelompok. Jumlah ini adalah pengelompokan implementasi ERP, bukan jumlah resmi fitur GnuCash.

Definisi status dan referensi per item tersedia pada [workflows.json](workflows.json). Bukti implementasi terdahulu ada di [audit sebelumnya](../finance-gnucash-flow-audit.md). Langkah dengan angka ada pada [golden scenarios](golden-scenarios.md).

## Buku, penyimpanan, pemulihan — F0

| ID | Workflow | Status web | Urutan/hasil GnuCash | Kekurangan saat ini | Rujukan CHM |
| --- | --- | --- | --- | --- | --- |
| BOOK-01 | Buku baru dan template COA | partial | Buat buku, pilih mata uang dan template, tinjau akun, simpan, buka lagi | Seed PPP tersedia; belum ada book wizard atau pemisahan beberapa buku | manual:ch03s02.html; manual:ch10s03.html |
| BOOK-02 | Buka beberapa buku | missing | Pilih buku berbeda dan kembali ke buku pertama tanpa mencampur saldo | Semua koleksi Finance saat ini satu entitas PPP | guide:ch02s04.html |
| BOOK-03 | Simpan dan Save As | partial | Commit transaksi lalu buat salinan buku dengan identitas dan format terpisah | Simpan database tersedia; belum ada ekspor buku atau Save As | guide:ch02s04.html |
| BOOK-04 | XML dan SQLite interoperabilitas | missing | Baca buku sumber, preview akun/jurnal/komoditas, validasi relasi, impor salinan, round-trip | Belum ada parser/serializer buku GnuCash | guide:ch02s04.html; guide:apas03.html |
| BOOK-05 | MySQL dan PostgreSQL transport | external | Pilih sumber database dan kredensial, validasi skema lalu baca/tulis buku yang dipilih | Memerlukan adaptor penyimpanan serta otorisasi koneksi; MongoDB bukan format buku GnuCash | guide:ch02s04.html |
| BOOK-06 | Backup dan restore | missing | Buat snapshot utuh, verifikasi, pilih snapshot, preview restore, pulihkan semua relasi | Belum ada workflow backup Finance termasuk audit/dokumen/konfigurasi | guide:ch02s05.html |
| BOOK-07 | Pemulihan jurnal log | missing | Pilih backup dan log yang cocok, replay pada salinan, periksa relasi bisnis | Audit web bukan parser replay .log GnuCash | guide:ch02s05.html |
| BOOK-08 | Kontrol akses bersamaan | partial | Buka buku yang sedang dipakai, tangani peringatan lock; backend SQL desktop bukan mekanisme kolaborasi multi-user | Web memiliki workflow lock dan revision check; perlu diperluas ke semua dokumen sebagai padanan proteksi buku pada web multi-user | guide:ch02s04.html |
| BOOK-09 | Properti buku dan counter | partial | Atur perusahaan, default pajak, nomor berikutnya, budget default dan opsi register | Pengaturan periode/pajak/akses ada; book options dan counters belum lengkap | manual:ch10s03.html |
| BOOK-10 | Migrasi buku lama | missing | Impor salinan, laporkan orphan/lot/komoditas/num/action, konfirmasi hasil tanpa menyentuh sumber | Belum ada import buku atau laporan rekonsiliasi migrasi | guide:ch02s06.html; guide:apa.html; guide:apas02.html |

Bukti kode utama: `backend/models/Finance.js`.

## Daftar akun dan struktur — F1

| ID | Workflow | Status web | Urutan/hasil GnuCash | Kekurangan saat ini | Rujukan CHM |
| --- | --- | --- | --- | --- | --- |
| ACCT-01 | Pohon akun dan saldo induk | available | Buka daftar akun, expand/collapse, lihat total subakun, buka register akun | Sudah ada; verifikasi baseline pada browser dan report rollup | manual:ch04s02.html |
| ACCT-02 | Tipe akun lengkap | partial | Buat bank, cash, credit card, asset, liability, equity, income, expense, AR/AP, stock, mutual fund dan trading | Belum ada credit card, securities, trading; legacy Currency perlu kompatibilitas impor | manual:ch05s04.html |
| ACCT-03 | Akun baru dengan saldo awal | partial | Isi identitas dan tanggal/nominal saldo awal; simpan akun serta jurnal lawan equity bersama | Saldo awal harus dibuat lewat jurnal manual terpisah | manual:ch05s04.html |
| ACCT-04 | Edit identitas akun | available | Ubah kode/nama/deskripsi, simpan, register lama tetap mengacu ID sama | Sudah ada dengan audit | manual:ch05s05.html |
| ACCT-05 | Ubah parent dan tipe | missing | Pindahkan akun, tinjau keluarga/komoditas/subakun, simpan tanpa siklus | Endpoint edit hanya menerima label dan status aktif | manual:ch05s05.html |
| ACCT-06 | Renumber subakun | missing | Pilih parent, prefix/interval, preview nomor, validasi duplikat lalu terapkan | Belum ada renumber batch | manual:ch05s06.html |
| ACCT-07 | Hidden berbeda dari nonaktif | missing | Sembunyikan dari pohon tetapi tetap tawarkan di transfer; Show Hidden memunculkannya | Web hanya punya isActive yang juga memblokir posting | manual:ch05s05.html |
| ACCT-08 | Placeholder | partial | Tandai grup read-only; grup tidak ditawarkan untuk posting tetapi anaknya boleh | Perilaku dasar ada; ubah placeholder existing belum ada | manual:ch05s04.html |
| ACCT-09 | Warna, catatan dan tax-related | missing | Atur warna tab, notes, flag pelaporan pajak lalu buka register/report terkait | Deskripsi belum setara notes/warna/tax mapping | manual:ch05s05.html |
| ACCT-10 | Hapus akun kosong | available | Pilih akun tanpa relasi, konfirmasi hapus, periksa daftar dan audit | Sudah ada dengan penolakan akun terpakai | manual:ch05s07.html |
| ACCT-11 | Hapus/pindah akun terpakai | missing | Tinjau subakun dan transaksi; pilih pemindahan/penghapusan yang didukung; periksa seluruh pasangan split | Web selalu menolak akun terpakai; detail dialog 5.17 harus diuji di buku disposable | manual:ch05s07.html |
| ACCT-12 | Cari/filter/sort akun | partial | Cari nama/kode, filter tipe/hidden/zero/unused, sort kolom dan pertahankan saat kembali | Hanya pencarian, collapse dan cutoff sederhana | manual:ch04s02.html |

Bukti kode utama: `backend/services/finance/accounts.js`.

## Register dan transaksi — F1

| ID | Workflow | Status web | Urutan/hasil GnuCash | Kekurangan saat ini | Rujukan CHM |
| --- | --- | --- | --- | --- | --- |
| REG-01 | Simpan transaksi dua akun | available | Pilih akun lawan, isi satu sisi jumlah, Enter/Simpan lalu kedua saldo berubah | Simpan langsung tersedia dan diuji; layout/input keyboard belum identik | manual:ch06s02.html; manual:ch04s03.html |
| REG-02 | Edit sel register existing | partial | Pilih sel transaksi tersimpan, ubah header/split, Enter commit, Escape/Cancel batalkan | Editor web masih modal detail; belum inline di sel existing | manual:ch06s06.html |
| REG-03 | Register multi-tab | missing | Buka akun A dan B, ubah filter masing-masing, pindah tab, kembali dengan posisi/editor sama | Web hanya satu accountId aktif dalam URL | manual:ch04s03.html |
| REG-04 | Basic, auto-split, transaction-journal | partial | Ganti mode tampilan lalu pilih transaksi agar split otomatis terbuka sesuai mode | Expand split ada; mode GnuCash belum tersedia | manual:ch04s03.html |
| REG-05 | Double-line dan memo/notes/action | partial | Tampilkan baris kedua, isi notes transaksi dan action split tanpa menukar Num | Hanya description/reference dan memo split | manual:ch04s03.html |
| REG-06 | Enter dan Tab | missing | Tab berpindah sel/split; Enter menyelesaikan edit dan pindah baris sesuai aturan register | Web memakai form submit dan tab browser biasa | manual:ch06s02.html; manual:ch04s03.html |
| REG-07 | Auto-fill deskripsi dan akun | missing | Ketik deskripsi transaksi lama lalu Tab untuk menyarankan akun/jumlah; klik mouse berbeda | Belum ada autocomplete transaksi terdahulu | manual:ch06s02.html; manual:ch04s03.html |
| REG-08 | Nomor otomatis dan shortcut tanggal | missing | Num plus/minus mengikuti nomor akun; shortcut tanggal dan kalender mempertahankan hasil input | Tanggal kalender ada; numbering dan shortcut khusus belum ada | manual:ch06s02.html; manual:ch04s03.html |
| REG-09 | Label debit/kredit sesuai akun | partial | Bank deposit/withdrawal, credit card payment/charge; formal labels bisa dipilih | Web memakai debit/kredit tetap | manual:ch04s03.html |
| REG-10 | Split banyak akun | available | Tambah/hapus split, validasi pasangan, simpan seluruh jurnal dan lihat dari akun lawan | Sudah ada pada form; belum seluruh interaksi inline | manual:ch06s04.html; manual:ch06s02.html |
| REG-11 | Auto Imbalance dan repair | different | Selesaikan entry belum berpasangan; buat split Imbalance mata uang itu dan tandai untuk diperbaiki | Web menolak simpan tidak seimbang; tidak membuat Imbalance otomatis | manual:ch06s04.html; manual:ch06s02.html |
| REG-12 | Edit tersimpan dengan revisi | available | Edit seluruh split dan header, simpan versi baru; revisi basi ditolak | Sudah ada dengan audit, pembatasan owner/periode/relasi | manual:ch06s06.html |
| REG-13 | Hapus transaksi utuh | different | Hapus transaksi beserta semua split; saldo semua akun berubah bersama | Web soft archive dan restore; jejak audit tambahan tetap dipertahankan | manual:ch06s07.html |
| REG-14 | Hapus split | partial | Hapus satu split lalu perbaiki/imbalance sesuai register; jangan menghapus pasangan diam-diam | Web hanya mengizinkan penyimpanan akhir yang seimbang | manual:ch06s09.html |
| REG-15 | Void dan unvoid | missing | Isi alasan, nolkan dampak semua split sambil menyimpan nilai asli, lalu unvoid memulihkan | Arsip dan reversal bukan pengganti status v | manual:ch06s11.html; manual:ch04s03.html |
| REG-16 | Reversal | partial | Buat jurnal lawan bertanggal kini, telusuri ke original dan lihat efek per tanggal | Sudah ada; permission dan aturan tanggal web lebih ketat | manual:ch06s08.html |
| REG-17 | Copy/cut/paste dan duplicate | partial | Salin seluruh transaksi ke baris baru; duplicate memilih tanggal dan Num baru | Duplicate ada; clipboard transaksi dan cut/paste belum ada | manual:ch06s10.html |
| REG-18 | Jump ke akun lawan | available | Pilih transfer/split lalu buka register akun lawan | Link transfer tersedia; posisi transaksi tujuan belum disorot | manual:ch06s12.html |
| REG-19 | Cari transaksi multi-kriteria | partial | Gabungkan tanggal/jumlah/deskripsi/memo/akun/status, refine hasil, buka search register | Hanya q, tanggal, akun, status dan pagination | manual:ch04s03.html |
| REG-20 | Sort/filter dan batas saldo | partial | Sort beberapa kunci, filter cleared/void/future, tampilkan present/future/reconciled/projected minimum | Register dasar dan saldo berjalan ada; variasi lanjutan belum ada | manual:ch04s03.html |
| REG-21 | Asosiasi file dan URL | missing | Pilih file atau URL, simpan, buka association, ganti/hapus, cancel tidak mengubah | Belum ada attachment/location pada jurnal | manual:ch06s03.html |
| REG-22 | Cetak cek satu/banyak | missing | Pilih transaksi/hasil cari, atur template/posisi/tanggal, preview lalu print | Belum ada layout cek atau wizard cetak | manual:ch06s15.html |
| REG-23 | Buka transaksi kosong | partial | Blank memindahkan fokus ke baris kosong tanpa mengubah transaksi lama | Entri cepat tersedia; tidak ada Blank toolbar/fokus register | manual:ch06s02.html; manual:ch04s03.html |

Bukti kode utama: `frontend/src/app/finance/_components/ledger-table.tsx`.

## Cleared dan rekonsiliasi — F2

| ID | Workflow | Status web | Urutan/hasil GnuCash | Kekurangan saat ini | Rujukan CHM |
| --- | --- | --- | --- | --- | --- |
| REC-01 | Status n/c/y | available | Klik n/c pada split; y hanya sesudah selesai rekonsiliasi | Sudah ada pada bank/cash | manual:ch06s11.html |
| REC-02 | Status f | not_supported_upstream | Tampilkan hanya bila benar didukung build; jangan membuat seolah frozen sudah tersedia | Manual menyatakan Frozen belum diimplementasikan | manual:ch06s11.html |
| REC-03 | Saldo awal/akhir dan outstanding | available | Mulai dari saldo rekonsiliasi lalu pilih mutasi yang ada di statement; mutasi lain tetap outstanding | Sudah ada dan diuji buku70 versus statement100 | manual:ch05s08.html; manual:ch04s05.html |
| REC-04 | Funds In/Out dan selection | partial | Pilih semua/per-baris di dua panel, sort kolom, periksa subtotal dan selisih | Web satu tabel pilihan; belum dua panel/shortcut lengkap | manual:ch05s08.html; manual:ch04s05.html |
| REC-05 | Postpone/resume | partial | Simpan progress tanpa y; buka lagi dan lanjutkan pilihan sebelumnya | Simpan pilihan draft tersedia; status/dialog berbeda | manual:ch05s08.html; manual:ch04s05.html |
| REC-06 | Selesai/buka kembali | partial | Selesaikan saat selisih nol; koreksi y melalui workflow yang jelas | Web hanya admin dapat reopen yang terakhir; lebih ketat dari desktop | manual:ch05s08.html; manual:ch04s05.html |
| REC-07 | Credit-card/loan reconciliation | missing | Rekonsiliasi liabilitas kartu/pinjaman lalu opsi mencatat pembayaran | Web memfilter rekening rekonsiliasi ke bank/cash | manual:ch05s08.html; guide:ch07s04.html; guide:ch08s07.html |
| REC-08 | Bunga dan biaya selama reconcile | partial | Tambahkan bunga/biaya dari dialog reconcile dan langsung terlihat dalam pilihan | Bisa dicatat terpisah; belum dialog bunga terintegrasi | manual:ch05s08.html |
| REC-09 | Subakun dan edit dari reconcile | missing | Include subaccounts lalu jump/edit jurnal dari jendela reconcile dengan hasil konsisten | Belum mendukung scope subakun pada statement | manual:ch05s08.html; manual:ch04s05.html |

Bukti kode utama: `backend/services/finance/reconciliation.js`.

## Jadwal dan Since Last Run — F2

| ID | Workflow | Status web | Urutan/hasil GnuCash | Kekurangan saat ini | Rujukan CHM |
| --- | --- | --- | --- | --- | --- |
| SCHED-01 | Jadwal dari transaksi | partial | Pilih transaksi, Schedule, isi nama/frekuensi, edit template, simpan | Buat dari template journal tersedia; belum dari tombol konteks transaksi | manual:ch06s13.html |
| SCHED-02 | Frekuensi dan anchor | partial | Atur frekuensi/interval/tanggal; akhir bulan dan tahun kabisat tetap berpatokan pada anchor | Daily/weekly/monthly/yearly tersedia; pola semi-monthly/multi-recurrence perlu ditambah | manual:ch06s14.html; manual:ch04s06.html |
| SCHED-03 | Batas occurrence dan tanpa akhir | missing | Pilih never end, end date atau jumlah occurrence lalu cek next due | Web mewajibkan endDate; belum batas hitungan | manual:ch06s14.html; manual:ch04s06.html |
| SCHED-04 | Editor split/formula | missing | Ubah akun/memo/formula jumlah variabel; isi variabel saat occurrence diproses | Template web snapshot split tetap | manual:ch06s14.html; manual:ch04s06.html |
| SCHED-05 | Reminder dan auto-create | missing | Atur reminder/create advance days; startup menampilkan occurrence yang perlu ditindak | Belum ada preferensi startup/reminder atau auto-create worker | manual:ch06s14.html; manual:ch04s06.html |
| SCHED-06 | Ignore dan postpone occurrence | missing | Skip satu tanggal; postpone tetap menyimpan tanggal asli untuk diproses nanti | Hanya generate sekali; tidak ada status per occurrence | manual:ch08s02.html |
| SCHED-07 | Review dan generate idempotent | partial | Review daftar To-create lalu commit satu batch dan buka transaksi hasil | Generate idempotent per tanggal ada; belum Since Last Run batch lengkap | manual:ch08s02.html |
| SCHED-08 | Edit/disable/delete jadwal | partial | Edit jadwal masa depan atau nonaktifkan/hapus tanpa mengubah jurnal yang sudah dihasilkan | Edit/disable ada; penghapusan dan last/next-run summary belum lengkap | manual:ch06s14.html; manual:ch04s06.html |
| SCHED-09 | Kalender upcoming | missing | Lihat hari terjadwal dan klik/hover tanggal untuk daftar transaksi | Web hanya tabel preview | manual:ch06s14.html; manual:ch04s06.html |

Bukti kode utama: `backend/routes/finance/planning.js`.

## Impor, ekspor dan pemetaan — F2

| ID | Workflow | Status web | Urutan/hasil GnuCash | Kekurangan saat ini | Rujukan CHM |
| --- | --- | --- | --- | --- | --- |
| IO-01 | CSV bank normalisasi | partial | Pilih base account, periode, preview row/total/duplicate lalu simpan | Paste CSV empat kolom tersedia; belum upload/mapping wizard | manual:ch06s16.html; guide:ch03.html |
| IO-02 | CSV mapping kolom | missing | Pilih encoding/delimiter/date/decimal/header, petakan kolom, simpan preset dan pakai lagi | Format web wajib date/reference/description/amount | manual:ch06s16.html; guide:ch03.html |
| IO-03 | CSV multi-split | missing | Kelompokkan header dan beberapa split, preview keseimbangan tiap transaksi, impor atomik | Belum ada grouped transaction importer | manual:ch06s16.html; guide:ch03.html |
| IO-04 | OFX/QFX | missing | Baca account ID/currency/FITID, kaitkan akun, match existing, simpan identitas impor | Belum ada parser dan dedup identitas bank | manual:ch06s16.html; guide:ch03.html |
| IO-05 | QIF banyak file | missing | Muat beberapa file, pilih format tanggal, map akun/kategori/payee dan cek hasil | Belum ada wizard QIF | manual:ch03s03.html; guide:ch03.html |
| IO-06 | AqBanking file formats | external | Parse CAMT/MT940 dan format yang didukung build melalui adaptor yang sesuai | Butuh parser/adaptor tambahan, bukan sekadar ubah ekstensi | manual:ch06s16.html; guide:ch03.html |
| IO-07 | Matcher dan Match Picker | partial | Saran match berdasarkan akun/nilai/tanggal/deskripsi; pilih update, match, new atau skip | Exact amount match/new manual ada; belum scoring dan batch decision | manual:ch06s16.html; guide:ch03.html |
| IO-08 | Import mapping history | missing | Ingat pemetaan payee/memo ke akun; edit/hapus aturan dan koreksi saran berikutnya | Belum ada Import Map Editor | manual:ch06s16.html; guide:ch03.html |
| IO-09 | Tambah jurnal dari mutasi | available | Pilih akun lawan untuk baris bank, derive jumlah/tanggal lalu create+match satu kali | Sudah ada dan diuji | manual:ch06s16.html; guide:ch03.html |
| IO-10 | Impor customer/vendor | missing | Preview kolom dan owner ID, create/update master, laporkan error tiap row | Belum ada importer master bisnis | guide:ch18s02.html |
| IO-11 | Impor invoice/bill | missing | Kelompokkan ID dokumen; invalid satu item membatalkan dokumen itu; dokumen lain diproses | Belum ada importer header/item/posting bisnis | guide:ch18.html |
| IO-12 | Ekspor akun dan transaksi | partial | Pilih akun/periode/splits, ekspor lossless lalu impor ulang untuk membandingkan | CSV laporan ada; bukan ekspor transaksi round-trip | manual:ch06s17.html |
| IO-13 | Batal impor dan duplikasi | partial | Cancel sebelum commit tidak menulis; retry setelah commit tidak menggandakan; draft dapat dibuang | Fingerprint dan discard draft ada; full import-job rollback/report belum ada | manual:ch06s16.html; guide:ch03.html |

Bukti kode utama: `backend/services/finance/bank.js`.

## Pelanggan, pemasok, invoice dan pembayaran — F2

| ID | Workflow | Status web | Urutan/hasil GnuCash | Kekurangan saat ini | Rujukan CHM |
| --- | --- | --- | --- | --- | --- |
| BIZ-01 | Master pelanggan/pemasok | partial | New/find/edit active parties dengan billing/shipping/terms/default tax/currency | Master ERP dipakai; field dan business overview belum setara | manual:ch07s03.html; manual:ch07s09.html |
| BIZ-02 | Billing terms | partial | Atur net days/due-day/discount; gunakan default pihak dan override dokumen | Jatuh tempo ERP ada; belum editor terms dan diskon pembayaran lengkap | manual:ch04s08.html; guide:ch13s02.html |
| BIZ-03 | Company dan document counters | partial | Atur identitas perusahaan dan pola nomor, buat dokumen baru tanpa duplikat | Format ERP ada; belum seluruh counter/default GnuCash | manual:ch04s08.html; guide:ch13s02.html |
| BIZ-04 | Itemized invoice/bill | partial | Tambah line qty/rate/akun/taxable/taxincluded/discount/action; total per line akurat | Dokumen ERP ada; posting Finance masih satu counter account per dokumen | manual:ch07s04.html; manual:ch07s10.html |
| BIZ-05 | Tax table per line | partial | Pilih tabel berisi beberapa tax components termasuk inclusive/exclusive dan akun masing-masing | Konfigurasi pajak Finance belum terhubung ke seluruh line invoice | manual:ch04s08.html; guide:ch13s02.html |
| BIZ-06 | Posting dokumen | available | Pilih post/due date dan AR/AP; jurnal dan open item diakui bersama | Sudah ada, nilai bersumber dari dokumen ERP | manual:ch07s04.html; manual:ch07s10.html |
| BIZ-07 | Unpost/edit/repost | partial | Unpost, edit sumber, repost dan verifikasi payment/lot relation tanpa kas ganda | Ada; alokasi aktif/nota kredit memblokir dan perlu dikoreksi dahulu | manual:ch07s04.html; manual:ch07s10.html |
| BIZ-08 | Invoice/vendor credit note | partial | Buat credit note sebagai dokumen, edit/post/unpost dan net dengan invoice/refund | Web credit note dibatasi sisa tagihan dan akun sumber; bukan siklus dokumen penuh | manual:ch07s04.html; manual:ch07s10.html |
| BIZ-09 | Partial dan multi-invoice payment | available | Pilih pihak, centang tagihan, ubah jumlah parsial, proses satu kas dengan beberapa alokasi | Sudah ada | manual:ch07s06.html; manual:ch07s12.html |
| BIZ-10 | Overpayment/prepayment | available | Terima/bayar lebih dahulu, simpan sisa AR/AP dan pakai untuk invoice berikutnya | Sudah ada dengan alokasi bertanggal | manual:ch07s06.html; manual:ch07s12.html |
| BIZ-11 | Edit Payment | partial | Buka pembayaran, ubah dokumen/nominal/pihak/transfer sesuai aturan dan simpan koreksi | Reallocate tersedia; ganti jumlah/akun melalui batal+catat ulang | manual:ch07s06.html; manual:ch07s12.html |
| BIZ-12 | Assign as Payment | partial | Pilih bank entry existing, pilih pihak/invoice dan konversi tanpa bank split baru | Dibatasi dua split, pilih invoice melalui detail sesudah penetapan | manual:ch07s06.html; manual:ch07s12.html |
| BIZ-13 | Pembatalan pembayaran | available | Balik kas+kontrol dan lepaskan alokasi bertanggal dalam satu commit | Sudah ada, matched/reconciled memerlukan koreksi lebih dahulu | manual:ch07s06.html; manual:ch07s12.html |
| BIZ-14 | Refund credit/uang muka | missing | Pilih sisa kredit pihak, catat kas keluar/masuk berlawanan lalu tutup kredit yang dipilih | Belum ada refund kas pihak | manual:ch07s06.html; manual:ch07s12.html |
| BIZ-15 | Write-off bad debt | missing | Pilih invoice, nilai dan akun bad debt, lunaskan receivable tanpa kas fiktif | Kontrol AR/AP dibatasi; belum workflow write-off khusus | guide:ch13s03.html |
| BIZ-16 | Cetak invoice dan statement | partial | Pilih dokumen/pihak, opsi item/tax/logo/stylesheet, preview PDF/HTML lalu print | Ekspor ERP dan statement CSV ada; belum semua printable business reports | manual:ch07s07.html; manual:ch07s04.html; manual:ch09s03.html |
| BIZ-17 | Customer/vendor jobs | missing | Buat job milik pihak, kaitkan invoice/bill, temukan dokumen dan report per job | Relasi PO/SO ERP bukan otomatis setara Customer Job GnuCash | manual:ch07s05.html; manual:ch07s11.html |
| BIZ-18 | Rebill vendor expense | missing | Tandai bill line yang dapat ditagih ke customer/job, buat invoice tanpa tagih dua kali | Belum ada hubungan billable/chargeback | guide:ch13s04.html |

Bukti kode utama: `backend/services/finance/business.js`.

## Karyawan, expense voucher dan payroll — F2

| ID | Workflow | Status web | Urutan/hasil GnuCash | Kekurangan saat ini | Rujukan CHM |
| --- | --- | --- | --- | --- | --- |
| EMP-01 | Employee master | missing | Buat/find/edit employee, alamat bayar, terms, currency, default rate/hour dan status | User ERP untuk login bukan master employee Finance | manual:ch07s13.html |
| EMP-02 | Expense voucher/credit note | missing | Pilih employee, itemize expense, post ke AP, reimbursen/net kredit lalu laporkan | Belum ada voucher engine | manual:ch07s13.html |
| EMP-03 | Chargeback customer/job | missing | Tandai expense employee yang dapat ditagih lalu kaitkan customer/job/invoice | Belum ada employee billable linkage | manual:ch07s13.html |
| EMP-04 | Pencatatan payroll manual | partial | Masukkan hasil hitungan eksternal ke salary, tax liabilities, employer costs dan net bank | Split manual mampu; report/filter per employee belum lengkap | guide:ch13s05.html |
| EMP-05 | Kalkulasi payroll otomatis | not_supported_upstream | Perhitungan pajak dan potongan dilakukan di luar GnuCash lalu hasilnya dibukukan | Guide tidak menjanjikan payroll engine; jangan klaim ini fitur desktop yang harus disalin | guide:ch13s05.html |

Bukti kode utama: `backend/models/Finance.js`.

## Anggaran — F2

| ID | Workflow | Status web | Urutan/hasil GnuCash | Kekurangan saat ini | Rujukan CHM |
| --- | --- | --- | --- | --- | --- |
| BUD-01 | Beberapa budget bernama | missing | Buat budget A/B dengan nama/notes/default; pilih untuk editor dan laporan | Web hanya angka per month/account tanpa budget header | manual:ch04s07.html; guide:ch14s02.html |
| BUD-02 | Grid akun x periode | partial | Edit sel banyak akun/period sekaligus dengan Enter; semua tipe akun bisa dibudget | Web form monthly/annual untuk income/expense saja | manual:ch04s07.html; guide:ch14s02.html |
| BUD-03 | Periode dan jumlah periode | partial | Pilih awal, unit/frekuensi dan jumlah kolom; ubah opsi tanpa merusak nilai lain | Monthly/annual terbatas | manual:ch04s07.html; guide:ch14s02.html |
| BUD-04 | Estimate from actual | missing | Pilih akun dan rentang historis, preview estimasi/rounding, terapkan ke budget | Belum ada estimasi | manual:ch04s07.html; guide:ch14s02.html |
| BUD-05 | All periods dan notes | missing | Set/add/multiply nilai rentang periode; simpan catatan per akun/periode | Belum ada batch edit atau notes | manual:ch04s07.html; guide:ch14s02.html |
| BUD-06 | Budget reports | partial | Bandingkan actual/variance lalu tampilkan budget income/balance sheet/flow/chart | Variance tabel ada; laporan projected lengkap belum ada | guide:ch14s03.html; manual:ch09s03.html |

Bukti kode utama: `backend/routes/finance/planning.js`.

## Laporan, grafik dan cetak — F3

| ID | Workflow | Status web | Urutan/hasil GnuCash | Kekurangan saat ini | Rujukan CHM |
| --- | --- | --- | --- | --- | --- |
| RPT-01 | Trial balance/neraca/laba rugi | available | Pilih cutoff dan periode, cek debit=credit dan equity termasuk retained earnings | Laporan dasar tersedia dengan exact money | manual:ch09s03.html; guide:ch10s03.html |
| RPT-02 | Arus kas | partial | Pilih akun kas/periode dan klasifikasi; telusuri ke transaksi dan periksa saldo awal/akhir | Kategori arus kas tersedia; opsi/chart GnuCash belum lengkap | manual:ch09s03.html; guide:ch10s03.html |
| RPT-03 | Transaction report | partial | Pilih beberapa akun, detail split, sort/subtotal dua tingkat, filter memo/status dan export | Web ledger/report sederhana saja | manual:ch09s03.html; guide:ch10s03.html |
| RPT-04 | General ledger dan account report | partial | Buka laporan akun/register, klik jurnal lalu kembali ke opsi semula | Register tersedia; seluruh printable register/general-ledger options belum ada | manual:ch09s03.html; guide:ch10s03.html |
| RPT-05 | Balance/income/expense charts | partial | Pilih seri waktu/akun/level dan pie/bar/scatter; angka sama dengan tabel ledger | Dashboard dasar ada; belum katalog grafik lengkap | manual:ch09s03.html; guide:ch10s03.html |
| RPT-06 | Aging dan party statements | partial | Pilih due/post date, aging buckets, alamat, credits dan cutoff; print/export | Aging dan statement tersedia; opsi cetak/filter belum setara | manual:ch09s03.html; guide:ch10s03.html |
| RPT-07 | Profitability, job dan employee reports | missing | Pilih pihak/job/employee dan periode untuk income/expense/paid/outstanding | Belum ada business reports lengkap | manual:ch09s03.html; guide:ch10s03.html |
| RPT-08 | Investment/performance/lot reports | missing | Tampilkan quantity, basis, quote source, gain realized/unrealized dan return | Belum ada engine securities | manual:ch09s03.html; guide:ch10s03.html |
| RPT-09 | Saved report configuration | missing | Save As konfigurasi bernama, buka ulang, edit opsi/copy/delete config | URL filter bukan named report configuration | guide:ch10s02.html; manual:ch09s02.html |
| RPT-10 | Multi-column dan custom reports | missing | Susun beberapa report pada satu halaman dan simpan konfigurasi bersama | Belum ada report composition atau custom report API | manual:ch09s05.html; manual:ch09s03.html |
| RPT-11 | Regional tax dan TXF | missing | Petakan akun ke kategori pajak yang didukung, pilih tahun lalu ekspor/print | Pajak Indonesia/Coretax tidak boleh dianggap otomatis sama dengan TXF regional | manual:ch09s03.html; guide:ch10s03.html |
| RPT-12 | Stylesheet dan print/PDF | partial | Pilih logo/font/footer/layout, page setup, preview, print atau PDF/HTML | Export report CSV tersedia; belum stylesheet/report printing lengkap | manual:ch09s04.html; manual:ch10s04.html |

Bukti kode utama: `backend/services/finance/reports.js`.

## Komoditas, kurs dan multi-mata-uang — F0

| ID | Workflow | Status web | Urutan/hasil GnuCash | Kekurangan saat ini | Rujukan CHM |
| --- | --- | --- | --- | --- | --- |
| FX-01 | Denominasi akun | missing | Pilih currency/commodity akun dan smallest fraction; saldo memakai quantity akun | Schema akun/jurnal hanya IDR dan semua split dua desimal | manual:ch05s04.html; guide:ch12.html |
| FX-02 | Amount berbeda dari value | missing | Satu split menyimpan quantity account commodity dan value transaction currency | Hanya debitMinor/creditMinor tersedia; perlu model rasional | manual:ch06s05.html; guide:ch12s02.html |
| FX-03 | Transfer kurs manual | missing | Pilih dari/ke currency, isi rate atau received amount, preview seluruh split dan rounding | Transfer web hanya IDR | manual:ch06s05.html; guide:ch12s02.html |
| FX-04 | Price database | missing | Tambah/edit/hapus quote pasangan commodity/currency/tanggal/source lalu gunakan di valuasi | Belum ada price model/editor | manual:ch08s06.html |
| FX-05 | Trading accounts | missing | Aktifkan book option; sistem membuat split trading per commodity, user tidak mengisi manual | Belum ada trading account generation atau balance per commodity | guide:ch12s03.html; manual:ch10s03.html |
| FX-06 | Valuasi dan sumber harga report | missing | Pilih report currency serta nearest/latest/weighted pricing, tangani missing quote | Report web menjumlahkan IDR langsung | guide:ch12s02.html; manual:ch09s02.html |
| FX-07 | Rekonsiliasi valuta asing | missing | Cocokkan statement dalam unit asli akun, tidak memakai nilai konversi laporan | Belum ada per-currency statement | manual:ch05s08.html; guide:ch12s02.html |
| FX-08 | Online quotes | external | Atur source/timezone/credential, preview quote bertanggal, tangani unavailable/stale | Membutuhkan provider serta adaptor; bukan frontend DLL | manual:ch11.html; manual:ch11s02.html; manual:ch11s03.html |

Bukti kode utama: `backend/models/Finance.js`.

## Sekuritas dan lots — F4

| ID | Workflow | Status web | Urutan/hasil GnuCash | Kekurangan saat ini | Rujukan CHM |
| --- | --- | --- | --- | --- | --- |
| SEC-01 | Security master | missing | Daftar namespace/exchange, symbol, name, identifier, fraction dan quote source | Belum ada commodity/security master | manual:ch08s07.html; guide:ch09s04.html |
| SEC-02 | Opening shares dan buy | missing | Catat quantity/unit price/value, bank/broker dan fee yang di-expense atau kapitalisasi | Belum ada amount/value atau security register | manual:ch08s04.html; guide:ch09s05.html |
| SEC-03 | Sell dan short position | missing | Jual/cover quantity, periksa saldo, proceeds, fees dan realized gain | Belum ada securities transaction assistant | manual:ch08s04.html; guide:ch09s07.html |
| SEC-04 | Dividend cash/reinvestment | missing | Catat dividend cash; reinvestment ditambah purchase; assistant memerlukan dua lintasan | Belum ada quantity ledger | manual:ch08s04.html; guide:ch09s08.html |
| SEC-05 | Return of capital | missing | Quantity tetap, basis berkurang, kas bertambah; hindari quote palsu dari price nol | Model saat ini menolak split nilai nol pada semua akun | manual:ch08s04.html; guide:ch09s09.html |
| SEC-06 | Stock split/reverse split/merger | missing | Ubah quantity/rasio tanpa mengubah cost basis; fractional cash diproses terpisah | Belum ada corporate action workflow | manual:ch08s04.html; guide:ch09s10.html |
| SEC-07 | Lots manual | missing | Buat lot/title/notes; link/unlink buy/sell split dan lihat balance serta closed date | Belum ada lot model | manual:ch08s10.html; guide:ch09s07.html |
| SEC-08 | Scrub lots dan capital gain | missing | Cocokkan basis historis dengan proceeds, buat gain journal, ulangi tanpa menggandakan | Belum ada basis/gain engine | manual:ch08s10.html; guide:ch09s07.html |
| SEC-09 | Long/short gain dan fee variants | missing | Pilih gross/net commissions dan manual gain versus lot engine, jaga basis konsisten | Belum ada security-specific validation | guide:ch09s07.html; guide:ch11.html; guide:ch11s04.html |
| SEC-10 | Security foreign currency | missing | Pisahkan gain harga security dari FX gain; valuasi dalam report currency | Bergantung FX dan commodity engine | guide:ch12s02.html; manual:ch08s04.html |

Bukti kode utama: `backend/models/Finance.js`.

## Pinjaman, aset dan penyusutan — F4

| ID | Workflow | Status web | Urutan/hasil GnuCash | Kekurangan saat ini | Rujukan CHM |
| --- | --- | --- | --- | --- | --- |
| LOAN-01 | Loan repayment calculator | missing | Hitung salah satu n/rate/PV/PMT/FV dari empat lainnya; compounding discrete/continuous dan timing pembayaran | Belum ada kalkulator | manual:ch08s08.html; guide:ch08s03.html |
| LOAN-02 | Mortgage/loan assistant | missing | Setup loan, initial principal, payment schedule, principal/interest/escrow split dan formula | Jurnal tetap dapat dimasukkan manual, belum assistant | manual:ch08s03.html; guide:ch08s04.html; guide:ch08s05.html |
| LOAN-03 | Pinjaman pribadi dan angsuran | partial | Catat disbursement, receipt principal/interest, sisa saldo dan reconcile | Bisa melalui split asset/liability; belum calculator/report khusus | guide:ch08s06.html |
| LOAN-04 | Aset dan prepaid expenses | partial | Catat pembelian aset/advance/prepaid dan amortisasi expense melalui split terjadwal | Jurnal dan fixed schedule tersedia; belum seluruh contoh/opsi reports diuji | guide:ch15s02.html; guide:ch15s03.html; guide:ch15s04.html; guide:ch15s05.html |
| LOAN-05 | Penjualan aset/gain-loss | partial | Balik biaya/akumulasi, terima proceeds dan catat gain/loss pada satu/sejumlah jurnal | Split manual mendukung; belum template/tutorial dan report khusus | guide:ch08s08.html; guide:ch11s04.html |
| LOAN-06 | Depresiasi manual | partial | Pilih perhitungan linear/geometric/sum-of-digits eksternal, catat biaya ke kontra-aset tiap periode | Bisa dengan jurnal manual; jangan mengklaim GnuCash memiliki asset-tax engine otomatis | guide:ch16s02.html; guide:ch16s03.html; guide:ch16s04.html |

Bukti kode utama: `backend/services/finance/transactions.js`.

## Preferensi dan perilaku tampilan — F3

| ID | Workflow | Status web | Urutan/hasil GnuCash | Kekurangan saat ini | Rujukan CHM |
| --- | --- | --- | --- | --- | --- |
| PREF-01 | Preferensi pengguna vs buku | missing | Ubah tampilan/keyboard per user; book properties berlaku ke seluruh buku | Pengaturan role/periode web belum terpisah dari preferences akuntansi | manual:ch10s02.html; manual:ch10s03.html |
| PREF-02 | Periode fiskal dan tanggal relatif | partial | Pilih awal/akhir fiskal; report this/previous quarter/year mengikutinya | Preset bulan dan tanggal manual ada; fiscal period belum lengkap | manual:ch10s02.html; manual:ch10s03.html |
| PREF-03 | Formal labels dan sign reversal | missing | Ganti label debit/credit vs deposit/charge dan cara menampilkan income/credit balance | Label dan normal balance masih statis | manual:ch10s02.html; manual:ch10s03.html |
| PREF-04 | Format angka/tanggal/locale | partial | Atur separator tanggal/angka/currency serta presisi display tanpa mengubah penyimpanan | i18n id/en ada; preference format lengkap belum ada | manual:ch10s07.html; manual:ch10s02.html |
| PREF-05 | Register defaults dan warna | missing | Pilih style/default lines, auto-complete, future separator, tab colors, sort defaults | Belum ada settings register | manual:ch10s02.html; manual:ch10s03.html |
| PREF-06 | Readonly threshold | partial | Atur batas usia transaksi yang read-only dan tandai garis cutoff | Period lock ada; bukan threshold jumlah hari | manual:ch10s02.html; manual:ch10s03.html |
| PREF-07 | Import/reconcile/schedule defaults | missing | Atur matcher preferences, clear/future defaults, auto interest/CC payment, reminder/create | Belum ada per-user defaults | manual:ch10s02.html; manual:ch10s03.html |
| PREF-08 | Warning reset dan help context | missing | Set warning yang dapat disembunyikan, reset, buka help sesuai layar aktif | Konfirmasi web ada; belum preference reset/context help | manual:ch10s06.html; manual:ch02.html |

Bukti kode utama: `frontend/src/app/finance/_lib/finance.ts`.

## Tools, integrasi dan otomasi — F3

| ID | Workflow | Status web | Urutan/hasil GnuCash | Kekurangan saat ini | Rujukan CHM |
| --- | --- | --- | --- | --- | --- |
| TOOLS-01 | Check and Repair | missing | Scan orphan/imbalance/split-value/lot links, preview temuan, terapkan repair dengan audit dan rollback | Web punya validasi input; belum repair assistant | manual:ch04s02.html; manual:ch04s03.html; manual:ch08s10.html |
| TOOLS-02 | Close Book | missing | Pilih closing date dan equity income/expense; buat closing per currency; undo lewat koreksi | Period lock bukan closing journal; GnuCash tidak mewajibkan penutupan tahunan | manual:ch08s09.html |
| TOOLS-03 | Online balance/transactions | external | Konfigurasi koneksi bank, autentikasi, fetch lalu match ke ledger | Belum ada adaptor online banking, bergantung dukungan bank/protokol | manual:ch08s05.html; manual:ch06s18.html |
| TOOLS-04 | Online transfer/direct debit | external | Isi order, review, otorisasi bank dan tangani status/idempotency; jangan hanya catat jurnal | Koneksi live membutuhkan integrasi dan otorisasi nyata; tidak akan diuji di buku produksi | manual:ch08s05.html; manual:ch06s18.html |
| TOOLS-05 | API/CLI/Python automation | partial | Jalankan operasi/report terotorisasi dan idempotent; ekspor hasil otomatis | REST dasar ada; belum kesetaraan script/report CLI; Python desktop bersifat opsional | guide:ch17.html; manual:ch11s03.html |
| TOOLS-06 | Format cek/mapping/stylesheet eksternal | missing | Impor/ekspor definisi template lalu preview sebelum dipakai | Belum ada format interoperability | guide:apb.html; manual:ch10s04.html |
| TOOLS-07 | Dokumentasi dan tutorial dalam app | partial | Buka petunjuk kontekstual dan contoh di buku latihan tanpa menulis buku pengguna | Petunjuk form tersedia; belum tutorial/sandbox lengkap | guide:ch01s04.html; manual:ch02.html; manual:ch03s04.html |

Bukti kode utama: `backend/routes/finance/index.js`.

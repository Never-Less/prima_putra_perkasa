# Kontrak implementasi berdasarkan studi GnuCash

Tanggal: 3 Desember 2026. Dokumen ini adalah rancangan untuk implementasi berikutnya, bukan perubahan schema yang sudah dijalankan. Perilaku sumber ditelusuri melalui [matriks](workflow-matrix.md); contoh angka ada di [golden scenarios](golden-scenarios.md).

## 1. Batas kesetaraan

Targetnya kesamaan hasil dan urutan kerja akuntansi yang tersedia di Guide/Manual, dengan interaksi web yang setara. Instalasi Finance::Quote, file di komputer, printer, Python bindings dan backend SQL memerlukan padanan web atau adaptor yang jelas. Jangan memberi tombol berhasil untuk kemampuan yang belum mempunyai engine/provider.

Dokumen sumber tidak menetapkan model permission, audit atau kolaborasi web. Ketiganya adalah kebutuhan ERP tambahan. Proteksi tersebut tetap berlaku, tetapi penolakan karena permission/lock harus menjelaskan objek dan tindakan koreksi yang diperlukan.

Perilaku yang masih ambigu, khususnya dialog penghapusan akun terpakai, varian lot, dan transaksi reconciled, harus dikonfirmasi pada buku latihan 5.17 sebelum dijadikan aturan final. Jangan meniru bug yang disebut dalam catatan manual sebagai perilaku yang diinginkan.

## 2. Struktur buku dan angka

| Entitas | Kontrak yang diperlukan | Kondisi web saat studi |
| --- | --- | --- |
| Book | Identitas buku, mata uang laporan/default, opsi bisnis, counters, fiscal settings; semua referensi terisolasi ke buku yang sama | Satu entitas PPP tanpa `bookId` |
| Commodity | Namespace/kode, currency atau security, fraction, informasi quote; identitas tidak hanya label | Hanya enum IDR |
| Account | Book, parent, type, commodity, fraction; hidden, placeholder dan nonaktif memiliki arti berbeda | Parent/basic type ada; nonaktif dan placeholder ada |
| Transaction | Book, transaction currency, tanggal, num, description, notes, source, revision, lifecycle | Journal dengan currency IDR dan pasangan debit/kredit |
| Split | ID stabil, account, signed amount dalam commodity akun, signed value dalam transaction currency, memo/action, reconcile, lot | Array tanpa ID split; nilai minor IDR dan memo/R |
| Price | Commodity pasangan, tanggal/waktu, nilai rasional, source/type | Belum ada price database |
| Lot/open item | Jenis lot, owner/account, split links, saldo terbuka/basis; business dan security memiliki aturan berbeda | Business open items dan allocation events ada |
| Saved configuration | Report definition/options, budget, import mapping, register view, user vs book preference | Sebagian filter URL dan pengaturan dasar |

Representasi rasional menggunakan integer string numerator/denominator, denominator positif, dan normalisasi deterministik. Operasi tidak boleh melalui floating point JavaScript. Fraction commodity dan aturan pembulatan harus eksplisit; denominasi tampilan bukan izin untuk membuang pecahan saat perhitungan.

Invarian transaksi: jumlah `value` seluruh split sama dengan nol dalam mata uang transaksi. Untuk akun yang commodity-nya sama dengan mata uang transaksi, amount dan value konsisten. Untuk FX/security, amount dapat berbeda dari value. Zero-quantity/nonzero-value split untuk penyesuaian basis/gain tidak boleh ditolak hanya karena quantity nol. Trading accounts memerlukan validasi commodity tersendiri ketika opsi trading aktif; jumlah nominal USD dan EUR tidak boleh dijumlahkan seolah unitnya sama.

Auto-Imbalance membuat split lawan eksplisit ke Imbalance-CUR dan menandai pekerjaan belum lengkap. Ini tetap jurnal seimbang. UI harus mengantar pengguna memperbaikinya; strict validation boleh digunakan pada draft editor tetapi tidak boleh diam-diam menghilangkan input atau membuat split sepihak.

ID split stabil diperlukan karena bank matching, reconcile dan lot tidak boleh berpindah ketika urutan baris berubah. Migrasi wajib mempertahankan pemetaan dari pasangan journal ID + line index lama. Jangan mengganti indeks tanpa memindahkan semua referensinya dalam transaksi yang sama.

## 3. Migrasi tanpa mengubah hasil buku lama

1. Inventaris semua relasi account/journal/source/document/payment/allocation/statement/schedule/budget/settings/audit; bentuk fixture salinan terisolasi.
2. Buat snapshot dan manifest versi/hash. Restore fixture dan verifikasi hasilnya terlebih dahulu.
3. Tambahkan identitas buku default dan commodity IDR. Ubah indeks unik menjadi scope buku setelah memeriksa duplikat; setiap query dan agregasi harus memfilter buku.
4. Map nilai minor lama secara persis: `3386648459 / 100` harus tetap `33.866.484,59`. Tanda debit/kredit mengikuti kontrak signed value. Jangan mengonversi melalui Number.
5. Beri ID stabil pada split dan pindahkan seluruh referensi line index, reconcile dan bank matching. Pertahankan ID dokumen, source key, urutan revisi, status arsip/reversal dan tanggal alokasi historis.
6. Dry run menghasilkan laporan jumlah objek, dangling references, saldo tiap akun, trial balance pada beberapa cutoff, open items/credits, allocation events dan reconciled totals sebelum/sesudah.
7. Uji rollback/restore dan interruption/retry. Jalankan migrasi nyata hanya sesudah seluruh perbandingan cocok; jangan melakukan dual write yang dapat meninggalkan format berbeda setengah jalan.

Tidak ada migrasi database nyata yang dijalankan pada tahap studi ini.

## 4. Lifecycle dan transaksi atomik

| Workflow | Transisi dan efek yang harus dipisahkan |
| --- | --- |
| Register manual | Buffer edit lokal → satu commit atomik → langsung memengaruhi saldo; Cancel membuang buffer; revision stale menghasilkan konflik yang dapat ditinjau |
| Edit tersimpan | Validasi seluruh split dan dependensi → ganti satu transaksi → satu revisi; jangan membuat pembayaran atau posting kedua |
| Delete | Hilangkan efek finansial seluruh transaksi; web boleh mempertahankan arsip/audit; restore memvalidasi kembali semua dependensi |
| Void | Pertahankan identitas, alasan dan nilai asli; efek split nol/status void; unvoid mengembalikan nilai melalui validasi; bukan sinonim archive atau reversal |
| Reverse | Buat transaksi lawan pada tanggal yang dipilih dan tautan dua arah; transaksi awal tetap dapat ditelusuri |
| Reconcile | `n`/`c`/`y` per split; draft/postponed review terpisah dari selesai; starting balance berasal dari riwayat, bukan angka untuk menutupi selisih |
| Invoice/bill | Draft itemized → posting journal dan business lot → open/partial/settled diturunkan dari alokasi; unpost/repost memiliki pemeriksaan dependensi |
| Payment | Kas/control journal satu kali; alokasi invoice terpisah dan bertanggal; reallocation mengubah settlement tanpa transaksi kas kedua |
| Credit/refund/write-off | Credit note mengurangi klaim; refund adalah arus kas keluar/masuk yang terpisah; write-off memakai expense/control, tanpa bank fiktif |
| Schedule | Template → occurrence dengan identitas tanggal asli → reminder/postponed/ignored/to-create → commit batch atomik; retry tidak menggandakan occurrence |
| Import | Upload/parse → mapping/preview → match decisions → validasi ulang/revision check → commit; Cancel preview tidak menulis ledger |
| Close Book | Transaksi income/expense ke equity per currency, dapat ditelusuri; terpisah dari period lock dan report date filter |

Semua operasi yang mengubah beberapa objek tetap memakai transaksi database dan proteksi concurrency. Idempotency mencakup command, buku, scope dan hash payload; retry dengan payload berbeda harus ditolak. Kegagalan setelah sebagian operasi tidak boleh meninggalkan journal tanpa lot/payment, atau statement match tanpa split yang sesuai.

Jangan memberi satu mesin generik izin mengedit AR/AP atau lot secara bebas. Register, business posting, bank import, stock assistant dan repair memiliki validator sesuai sumbernya, tetapi memakai invarian ledger yang sama.

## 5. Register dan navigasi yang harus tampak bagi pengguna

- Satu baris kosong untuk entry; edit terjadi di sel dengan buffer satu transaksi. Enter, Tab, Shift+Tab, Escape, pindah transaksi dan klik tab memiliki hasil yang terdokumentasi dan diuji.
- Basic/auto-split/transaction-journal serta single/double line mengubah tampilan, bukan menciptakan journal lain. Memo split, transaction notes, action dan Num tidak dicampur menjadi satu field.
- Akun lawan dapat di-jump; transaksi yang sama terlihat konsisten dari kedua akun. Register beberapa akun memiliki filter/scroll/selection masing-masing.
- Saldo berjalan dihitung dari seluruh transaksi dalam cakupan, bukan hanya halaman tabel yang terlihat. Filter tanggal/status harus menjelaskan apakah opening balance disertakan.
- Account tree, register, general journal, budget, schedules, reports dan preferences mempunyai tujuan URL terpisah. Back/forward/reload mempertahankan konteks tanpa mengarahkan semuanya ke ledger.
- Hidden tetap tersedia dalam transfer; placeholder tidak menerima posting. Akun nonaktif mengikuti aturan ERP yang dijelaskan tersendiri.
- Format debit/kredit formal atau deposit/withdrawal/payment/charge disesuaikan jenis akun dan preferensi. Penggantian label tidak membalik nilai tersimpan.
- Error disajikan pada field/baris terkait, dengan data input tetap ada. Pengguna melihat konflik revisi dan dependensi yang menghalangi, bukan hanya pesan gagal umum.

## 6. Reports, impor dan integrasi

Report engine membutuhkan cutoff, commodity, valuation policy, price source/date, grouping/subtotal, closing/void treatment dan saved options. Missing quote harus tampak sebagai kondisi data; jangan diam-diam menganggap kurs satu. Drill-down membawa konteks report ke transaksi sumber. Print/PDF tidak membuat journal atau menandai dokumen paid.

Matcher impor harus membedakan transaksi baru, transaksi existing yang diperbarui/matched, skipped dan duplicate. Mapping kolom, decimal/date locale, bank external ID dan account mapping adalah data tersimpan tersendiri. Multi-split disimpan utuh. Impor business memvalidasi per kelompok invoice: baris invalid tidak boleh menghasilkan invoice parsial; hasil batch menunjukkan kelompok sukses dan gagal.

Quote retrieval, bank fetch dan bank order adalah tiga kemampuan berbeda. Quote memperbarui harga; fetch transaksi melalui matcher; bank order mempunyai status pending/rejected/settled serta otorisasi provider. Pembukuan transfer dalam web tidak berarti uang sudah dipindahkan bank. Fixture digunakan sebelum pengujian provider sandbox.

XML/SQL book interoperability harus menjaga GUID, commodities, lots, business objects dan opsi; CSV transaksi bukan backup buku utuh. File association desktop diterjemahkan menjadi attachment/link dengan izin akses web. API/CLI merupakan padanan automation, bukan eksekusi arbitrary Python pengguna di server ERP.

## 7. Urutan pekerjaan yang dapat dinilai

| Paket | Hasil yang harus dapat direview | Bukti minimum |
| --- | --- | --- |
| F0 | Kontrak rational/book/split dan migrasi fixture, backup/restore, legacy IDR adapter | G01/G02/G30/G32/G37; saldo dan semua referensi identik setelah round-trip |
| F1 | Akun lengkap dan register editing/keyboard/lifecycle | G03–G13; desktop/web comparison, saldo kedua sisi, Cancel/conflict |
| F2a | Reconcile + matcher/import formats | G14–G19; outstanding, R state, dedup, preview/cancel/commit |
| F2b | Business/employee/payment lifecycle | G20–G26/G35; historical open items, tax per line, refund/write-off tanpa kas ganda |
| F2c | Scheduled occurrences dan named budgets | G27–G29; anchor/formula/batch state, saldo tidak berubah saat preview |
| F3 | Report definitions/preferences/print/repair/close/API | G36/G38/G40; saved options dan hasil cutoff konsisten |
| F4 | FX/trading/security/lots/loan tools dan integrasi terkait | G30–G34/G39; exact units/value/basis/gain dan provider fixture |

Urutan tersebut adalah dependensi, bukan klaim semua item satu fase dapat selesai dalam satu perubahan. F1 yang tidak mengubah format angka dapat dikerjakan mandiri; fitur yang memakai FX/sekuritas menunggu F0. Status item baru dinaikkan setelah bukti spesifiknya tercatat di matriks. Skenario desain dalam repositori tidak dihitung sebagai test yang sudah lulus.

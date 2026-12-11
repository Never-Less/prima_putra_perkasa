# Target kesetaraan Finance web dengan GnuCash 5.17

Permintaan pengguna: pelajari seluruh workflow/behavior GnuCash dan jadikan seluruh kemampuan yang dapat dilakukan dalam panduannya tersedia pada website ERP. Dokumen ini menetapkan cakupan, bukan pernyataan bahwa seluruh fitur sudah selesai.

## Sumber dan batas bukti

- Instalasi lokal teridentifikasi versi **5.17** di `C:\Program Files (x86)\gnucash`.
- Guide dan Manual CHM Inggris dari instalasi itu sudah diekstrak ke direktori riset yang diabaikan Git. [Indeks referensi](reference-index.json) mencatat hash sumber dan setiap referensi HTML/anchor agar hasil dapat ditelusuri.
- Cakupan indeks mencakup seluruh **18 bab Guide**, **11 bab Manual**, dan lampiran. Ada **833 referensi** (460 Guide dan 373 Manual), termasuk judul bab, tabel, ilustrasi, dan dokumentasi. Angka tersebut **bukan 833 workflow** dan **bukan bukti seluruh behavior telah diuji**.
- [Panduan konsep resmi](https://www.gnucash.org/docs/v5/C/gnucash-guide/index.html) dan [manual teknis resmi](https://www.gnucash.org/docs/v5/C/gnucash-manual/index.html) dipakai untuk penelusuran silang. Website v5 dapat berubah; CHM 5.17 menjadi snapshot versi lokal.
- Kontrol native yang sudah diamati sebelumnya: Accounts → Checking Account → Savings Account → Accounts. Ini membuktikan navigasi jendela, bukan verifikasi semua dialog. Pada tahap ini penelusuran lanjutan memakai CHM dan kode; dialog lain belum diklaim telah diuji di desktop.
- Source engine/register 5.17 yang tersedia dari riset sebelumnya menjadi rujukan terpilih, bukan klaim bahwa seluruh source tree telah dibaca. Kode ERP ditulis mandiri.

## Hasil inventaris awal

[156 unit workflow pada 15 kelompok](workflow-matrix.md) sudah memiliki urutan aksi, hasil yang diharapkan, status web, rujukan bab, dan bukti kode utama. Mesin dapat membaca [workflows.json](workflows.json).

Gunakan [peta seluruh bab](chapter-coverage.md) untuk menelusuri Guide/Manual, [kontrak implementasi](implementation-contract.md) untuk perubahan engine dan lifecycle, serta [40 skenario angka/state](golden-scenarios.md) untuk pembandingan rinci. [Hasil validasi dokumen](validation-result.json) hanya memeriksa konsistensi inventaris, relasi skenario, dan keberadaan sumber/kode; bukan hasil uji aplikasi.

| Status awal | Jumlah | Arti |
| --- | ---: | --- |
| available | 15 | Alur dasarnya ada; kesetaraan semua varian belum diklaim |
| partial | 59 | Ada mekanisme dasar, tetapi langkah/opsi/exception belum lengkap |
| different | 2 | Semantik web berbeda, seperti strict balance vs Imbalance dan soft archive vs delete |
| missing | 73 | Belum ada workflow setara |
| external | 5 | Bergantung provider, protokol, adaptor atau otorisasi eksternal |
| not_supported_upstream | 2 | Panduan sendiri menyatakan belum ada atau bukan fitur otomatis GnuCash |

Jumlah ini merupakan pengelompokan pekerjaan untuk ERP, bukan hitungan resmi fitur GnuCash atau persentase penyelesaian. Item `partial` tidak boleh dihitung selesai hanya karena endpoint atau tombolnya ada.

## Definisi selesai untuk satu workflow

Setiap item harus melewati urutan: telaah semantik dokumentasi → konfirmasi UI/engine versi 5.17 pada buku latihan → implementasi data dan aturan → API → UI/keyboard → pengujian hasil ledger dan failure paths → browser/desktop comparison → dokumentasi hasil dan batasnya. Catat bukti di item terkait. Jangan mengubah status menjadi setara hanya dari inspeksi nama menu.

Satu skenario wajib mengikuti trigger, field default/wajib, aksi, efek save, efek cancel, dampak ke seluruh akun/lots/open items, back/reload, edit/void/delete/reverse, locked/reconciled cases, dan retry/concurrency bila berlaku. [Skenario penerimaan](acceptance-scenarios.json) mencakup semua 156 item; [golden scenarios](golden-scenarios.md) memberi contoh angka dan state rinci. Semua skenario baru berstatus **specified-not-run**, sampai benar diuji.

## Urutan implementasi dan dependensi

### F0 — kontrak data dan buku

Tetapkan model buku, komoditas dan bilangan rasional, pisahkan quantity akun dari value mata uang transaksi, serta buat migrasi IDR yang mempertahankan nilai sen `.59`, ID dan semua relasi. Desain engine ini mendahului FX/sekuritas. Tidak boleh sekadar menambah pilihan currency pada schema IDR lama.

Buku baru, backup/restore, impor buku GnuCash dan konfigurasi per buku membutuhkan isolasi `bookId` serta indeks unik per buku. Seluruh account/journal/item/payment/statement/schedule/report harus memiliki scope konsisten. Uji migrasi pada salinan dan hasilkan laporan rekonsiliasi sebelum menyentuh buku produksi.

### F1 — kesetaraan kerja register dan akun

Prioritaskan inline cell editing, Enter/Tab, auto-fill, transaction notes/split action, multi-tab register, gaya basic/auto-split/journal, hidden vs placeholder, opening balance akun, account move/renumber, void/unvoid, clipboard, document association dan pencarian lanjutan. Sediakan Imbalance yang terlihat untuk entry belum lengkap tanpa pernah menyimpan ledger tidak seimbang.

### F2 — workflow operasional lengkap

Lengkapi reconcile pada kartu kredit/liabilitas/subakun, bunga, import mapping/matcher, OFX/QIF/multi-split dan business imports. Setelah itu item-level account/tax/discount, invoice/credit note/refund/write-off, jobs, employee vouchers, Since Last Run/formulas/reminders dan editor budget multi-periode. Setiap dokumen bisnis tetap melalui posting/lot workflow, bukan bypass melalui jurnal AR/AP manual.

### F3 — laporan, preferensi dan tools

Bangun report definitions dan opsi tersimpan, grouping/subtotal, print/PDF/stylesheet, customer/vendor/employee/job reports, fiscal preferences, check printing, Check & Repair, Close Book dan API/CLI equivalents. Penyimpanan preference per pengguna harus dipisahkan dari book options bersama.

### F4 — FX, investasi, pinjaman dan varian lanjut

Setelah F0 stabil: kurs/price source/trading, security register, corporate actions, lot basis/gain dan investment reports, loan calculator/assistant, serta semua contoh asset/depreciation dalam Guide. Bagian laporan FX/sekuritas bergantung engine F0/F4 meskipun keluarga laporan umum masuk F3.

Integrasi quote/bank merupakan jalur terpisah setelah kontrak provider tersedia. Kemampuan menerima file OFX tidak berarti bisa mengirim transfer bank. Koneksi saldo/transaksi dan order bank harus dibedakan, beserta status, idempotency dan otorisasi provider.

## Hal yang tidak boleh salah ditafsirkan dari panduan

- Payroll dalam Guide adalah pencatatan hasil hitungan luar; GnuCash tidak memiliki integrated payroll tax engine.
- Depresiasi dibahas sebagai metode hitung dan jurnal berkala; jangan mengklaim ada wizard pajak aset otomatis bila desktop tidak menyediakannya.
- Status `f` Frozen tertulis belum diimplementasikan. Target yang benar adalah kemampuan yang tersedia, bukan menghidupkan fitur kosong seolah berasal dari GnuCash.
- Stock Assistant bukan kalkulator cost basis otomatis; lot engine dan input gain manual merupakan alur berbeda. Reinvestment melalui assistant memerlukan pencatatan dividend dan pembelian terpisah.
- Multi-user web memerlukan concurrency/permissions tersendiri. Menyimpan buku GnuCash di SQL tidak membuat desktop menjadi aplikasi multi-user.
- Close Book tidak wajib untuk membuat laporan tahunan yang benar, dan bukan pengganti period lock.
- Beberapa bagian manual memuat istilah/perilaku legacy atau catatan belum diimplementasikan. Konflik dengan versi 5.17 harus diselesaikan lewat buku latihan dan source terpilih, bukan disalin mentah.

## Keputusan pengguna yang tetap berlaku

Transaksi manual disimpan langsung dan dapat diedit dengan riwayat revisi. Seluruh koreksi tetap berpasangan, tidak menggandakan kas, dan tidak memutus relasi dokumen/reconcile. Audit, kepemilikan, izin dan isolasi database web dipertahankan sebagai kebutuhan ERP.

Tahap ini adalah baseline riset/spesifikasi. Implementasi seluruh matriks belum selesai; status dan skenario harus diperbarui berdasarkan bukti saat setiap fase dikerjakan.

# Pembaruan alur 3 Desember 2026

Keputusan pengguna terbaru mengganti kebijakan draf wajib: transaksi manual dan occurrence rutin yang dicatat langsung posted, serta transaksi manual tersimpan dapat diedit dengan revision check dan audit. Hapus/pulihkan berlaku untuk seluruh transaksi manual yang memenuhi perlindungan periode/keterkaitan. Bagian historis di bawah yang menyebut posted manual immutable atau staf hanya dapat membuat draf tidak lagi menggambarkan perilaku terbaru.

Rincian urutan transaksi, pembayaran, unpost/repost dokumen, impor, rekonsiliasi outstanding, jadwal dan laporan pihak ada di [audit alur GnuCash](finance-gnucash-flow-audit.md). Dokumen tersebut juga mencatat perbedaan yang masih tersedia dan batas bukti pengujian.

---

# Finance PPP — audit, desain, dan status

## Audit sebelum implementasi (27 November 2026)

- Frontend Next.js 16 App Router, React 19, TypeScript, Tailwind; komponen AppDateInput, requestApi, i18n id/en, dan usePersistentQueryValues dapat digunakan ulang.
- Backend Express 5, Mongoose 9, MongoDB; Bearer JWT, admin/staff, CORS APP_ORIGINS, validasi Origin/Referer, dan documentMutation dengan transaksi MongoDB serta shared workflow lock sudah tersedia.
- Customer/Supplier adalah master yang digunakan kembali. Invoice memiliki detail barang, subtotal, ppnAmount, grandTotal, dueDate, paymentTerm, tetapi pembayaran memakai isPaid/tanggalBayar. Pembelian memiliki nilaiNota dan tanggalJatuhTempo, tanpa rincian DPP/PPN yang cukup untuk menyimpulkan pajak masukan.
- PurchaseOrder sebenarnya dipakai sebagai SO pada UI. SuratJalan merupakan pengiriman; tidak ditemukan perpetual inventory/valuation engine. Tidak akan ada posting otomatis PO/SO/pengiriman atau HPP berdasarkan asumsi.
- CashAccount/CashTransaction adalah kas operasional single-entry, termasuk openingBalance langsung. LaporanKeuangan menyimpan biaya manual bulanan. Keduanya belum merupakan general ledger dan tidak boleh digabung tanpa rekonsiliasi saldo cutover.
- Tes existing menggunakan node:test; backend npm test sebelumnya placeholder. Migrasi berbentuk script Node.
- Git bersih saat audit dimulai.

## Referensi GnuCash

Dokumentasi utama yang diperiksa: [Concepts](https://www.gnucash.org/docs/v5/C/gnucash-guide/), [Manual](https://www.gnucash.org/docs/v5/C/gnucash-manual/), [Business quick start](https://wiki.gnucash.org/wiki/GnuCash_Quick_Start_Guide_For_Business_Users), [SQL](https://wiki.gnucash.org/wiki/SQL), [API](https://code.gnucash.org/docs/STABLE/), [source](https://github.com/Gnucash/gnucash), [docs repository](https://github.com/Gnucash/gnucash-docs).

Bab yang diperiksa: accounts/hierarchy, common transaction operations dan transfer, AR/AP (invoice/bill posting dan credit notes), process payments (partial/prepayments), tax tables/billing terms, reports/classes, budgets, currencies. Prinsip yang diterapkan: account–transaction–split; dokumen operasional belum menjadi pengakuan akuntansi; payment allocations berbeda dari journal amounts. ERP memakai reversal immutable sebagai kontrol web multi-user yang lebih ketat daripada edit/unpost desktop GnuCash. Tidak ada kode GPL atau aset visual disalin.

`D:\GnuCash` berisi buku XML gzip `Prima Putra Perkasa.gnucash`, 77 akun (termasuk ROOT), 3 transaksi (masing-masing 2 split), tanpa invoice/customer/vendor/budget/schedule. Akun belum memiliki kode. Currency transaksi IDR dan denominator nominal 100. Program GnuCash 5.17 terdeteksi di `C:\Program Files (x86)\gnucash\bin\gnucash.exe` melalui version metadata executable. Buku dan backup hanya dibaca; saldo dan data privat tidak dimasukkan ke repository. COA contoh Indonesia ditulis sendiri, bukan impor buku tersebut.

## Dependensi integrasi dan keputusan

1. Modul baru `/api/finance` dan `/finance` menggunakan koleksi terpisah; kontrak CRUD lama dipertahankan. Data legacy tidak diubah atau dianggap sudah diposting.
2. Posting invoice bersifat eksplisit, membaca ulang dokumen dalam transaksi, menyimpan snapshot sumber dan unique source key. Pembelian membutuhkan master supplier dan nominal pajak eksplisit karena struktur legacy tidak cukup. Tidak ada pengakuan hanya karena PO dibuat.
3. Posting dan seluruh mutasi finance menggunakan lock dokumen yang sama dengan workflow invoice/SO/SJ existing. CRUD Pembelian lama belum seluruhnya menggunakan lock tersebut. Snapshot akuntansi tidak mengikuti edit dokumen operasional berikutnya; freeze/versioning sumber dan penanganan drift wajib dituntaskan sebelum cutover penuh.
4. Semua nominal API finance adalah string desimal; simpan sebagai string integer minor units (2 desimal) dan hitung dengan BigInt, bukan Number. Default IDR; posting lintas currency ditolak sampai engine FX tersedia.
5. Transaksi MongoDB wajib replica set/sharded cluster, termasuk development. Tidak ada fallback non-atomic. Script migrasi membuat koleksi/index dan lock; tidak mengubah data legacy. Backup dahulu dan uji pada staging sebelum cutover produksi.
6. Buku pertama khusus entitas PPP. Tidak ada entity selector maupun akses antarperusahaan. Admin existing dapat administrasi finance; akses staff diberikan terpisah di FinanceAccess (staff/viewer). Default staff tidak memiliki akses finance.

## Tahapan dan acceptance criteria

- Foundation: COA unik/hierarki, draft/post/reverse, split balanced, periode terkunci, idempotency, exact money, register dan audit; semua jalur mutasi terautorisasi dan atomic.
- Business: snapshot Invoice/Pembelian existing, invoice/bill journals, receipts/disbursements, allocation parsial/multi-dokumen/advance, saldo dihitung dari ledger dan alokasi.
- Cash/reporting: bank transfer, neraca saldo/neraca/laba rugi, opening/closing register, CSV; rekonsiliasi bank asli harus memiliki statement records dan lock matched splits sebelum dianggap selesai.
- Advanced: budgets, schedules, FX, fixed assets hanya dinyatakan selesai setelah tersedia API/UI dan tes yang relevan.

## Implementasi yang tersedia

Workspace `/finance` terhubung dari navigasi ERP, dengan UI id/en dan komponen/pola ERP existing. Akun, jurnal, register, piutang, utang, bank/kas, laporan, anggaran/rutin, dan pengaturan tersedia dalam satu halaman dengan detail/form. Query parameter menyimpan tab, pencarian, status jurnal, tanggal, akun, halaman, ukuran halaman, detail, dan return URL. Navigasi sumber invoice/pembelian menerima safe return URL untuk kembali ke state finance saat ditutup atau selesai disimpan.

### Pemetaan terhadap GnuCash

| Area | Implementasi ERP | Status / batas |
| --- | --- | --- |
| Account tree | Kode unik, hierarki, kelompok nonposting, currency IDR, aktif/nonaktif, register dan COA contoh 25 akun | Tersedia; nama/tipe/hierarki existing belum memiliki editor. Saldo kelompok di UI adalah saldo langsung, bukan rollup anak |
| Transaction/splits | Jurnal 2–200 split, debit/kredit positif, balance validation, draft→posted, reversal terhubung, audit | Tersedia; admin dapat edit draf dengan revision check, hapus ke arsip, dan restore; posted memakai reversal |
| Opening balances | Jurnal manual berimbang ke akun Saldo awal/Modal | Tersedia untuk akun nonkontrol; opening AR/AP perlu migrasi open items, belum tersedia |
| Business posting | Invoice→Dr AR, Cr pendapatan dan PPN keluaran; Pembelian→Dr beban/aset dan PPN masukan, Cr AP | Tersedia secara eksplisit; invoice memakai subtotal/pajak historis, bukan menghitung ulang pajak. Bill memakai nilaiNota total dan nominal PPN eksplisit |
| Payments / lots | Receipt/payment, multi-invoice allocations, partial payments, advance dan later allocation | Tersedia; saldo kontrol dan saldo alokasi berbeda secara sengaja untuk kredit belum dialokasikan |
| Credit notes | Nota kredit pelanggan/pemasok ke akun jurnal asli, otomatis dialokasikan ke dokumen asal; batas nilai dan pajak kumulatif | Tersedia untuk sisa belum dilunasi; refund tunai, kredit atas dokumen lunas, retur stok/kuantitas, write-off dan pembatalan pembayaran masih pending |
| Bank/cash | Akun bank/kas/kas kecil, transfer, jurnal pengeluaran/penerimaan, CSV normalized, manual matching, unmatch sebelum selesai, riwayat rekonsiliasi | Parsial: rekonsiliasi akhir memerlukan ledger closing = bank closing, belum mendukung penyesuaian outstanding checks. Belum ada edit/cancel import atau attachment bukti kas kecil |
| Reconciliation protection | Split tidak dapat dicocokkan dua kali; jurnal matched tidak dapat dibalik; posting bank bertanggal sebelum/tepat rekonsiliasi terakhir ditolak | Tersedia; koreksi setelah rekonsiliasi memakai tanggal berikutnya, reopen reconciliation belum tersedia |
| Reports | Neraca saldo, neraca (termasuk laba ditahan sebelum rentang), laba rugi, arus kas, general journal dan account ledger/register | Tersedia dari posted/reversed journals. Arus kas memakai kategori eksplisit per jurnal; unclassified terlihat, transfer internal net nol |
| Aging / outstanding | AR/AP per pihak dan dokumen, bucket current/1–30/31–60/61–90/>90, saldo kredit dan riwayat payment | Tersedia sebagai daftar; customer/vendor statement formal dengan opening/running balance dan comparison periods masih pending |
| Tax tables | Tarif, DPP numerator/denominator (termasuk nilai lain), inclusive/exclusive, halfUp/down/up, tanggal efektif, akun pajak, preview API, referensi faktur pajak pada jurnal sumber | Parsial: belum terhubung ke editor invoice legacy, belum ada tax return/reconciliation export, rounding saat ini sampai minor unit 0,01 IDR; tidak ada Coretax integration |
| Budget | Bulanan per income/expense account, anggaran tahunan dibagi 12 dengan sisa sen tepat, actual dan variance per bulan | Tersedia; filter tanggal dibulatkan ke bulan penuh untuk budget, belum ada budget versions/forecasted balance sheet |
| Scheduled transactions | Template jurnal manual, pengulangan bulanan dengan day clamping, preview, generate draf idempotent, posting admin | Parsial: belum ada scheduler background, formula variabel, recurrence lain, atau disable/edit template |
| Export | CSV mutasi akun dengan nominal desimal exact dan perlindungan formula injection | Parsial: PDF, XLSX, export seluruh jenis laporan belum tersedia |
| Access | Admin ERP sebagai finance admin; grants finance staff/viewer terpisah; Bearer dan proteksi Origin existing | Tersedia untuk satu entitas PPP; bukan implementasi multi-company |
| FX / fixed assets | Field currency disediakan, IDR-only posting enforced; akun aset dan template beban tersedia | Engine kurs historis/trading gains, asset register dan automatic depreciation masih pending |

Tidak ada impor saldo/transaksi buku GnuCash atau penggabungan kas legacy yang dijalankan. Tidak ada penggantian master customer/vendor, PO recognition, stock valuation, ataupun HPP otomatis.

## Kontrak API

Model koleksi disediakan di `backend/models/Finance.js`: FinanceAccount (tree); FinanceJournal (header dan embedded splits); FinanceOpenItem (snapshot pengakuan invoice/bill); FinancePayment (receipt/disbursement/credit journal); FinanceAllocation (relasi many-to-many payment→open item); FinanceStatement/FinanceStatementLine (bukti bank dan match per split); FinancePeriod, FinanceAccess, FinanceAudit, FinanceTax, FinanceBudget, dan FinanceSchedule. FinanceJournal.sourceKey, kode akun, pasangan allocation, fingerprint bank, dan matchKey memiliki unique index. Tidak ada koleksi master customer/vendor baru. Saldo akun tidak disimpan sebagai field editable.

Semua endpoint di bawah berada di `/api/finance` dan memerlukan Bearer JWT serta finance grant (admin ERP otomatis). Semua mutasi memerlukan Origin/Referer yang diizinkan konfigurasi CSRF existing.

| Endpoint | Peran / tujuan |
| --- | --- |
| `GET /access`, `/accounts`, `/journals`, `/journals/:id`, `/register/:id`, `/reports` | Semua finance roles; journal list menerima q/state/from/to/accountId/page/pageSize/visibility; laporan/register from/to; register menerima includeChildren=true/false |
| `POST /accounts`, `/accounts/seed`; `PATCH /accounts/:id` | Admin; buat akun, seed idempotent, active toggle serta edit code/name/description dengan audit |
| `POST /journals` | Staff/admin, draf manual, `idempotencyKey` wajib |
| `POST /journals/:id/post`, `/journals/:id/reverse` | Admin; reverse membutuhkan postingDate dan reason, hanya manual/transfer |
| `GET /source-options?kind=receivable|payable`, `/party-options?kind=...` | ID + label minimal; 100 sumber terbaru, tanpa dokumen yang sudah diposting |
| `POST /sources/:kind/:id/post` | Admin; postingDate, controlAccountId, counterAccountId, optional taxAccountId/taxInvoiceReference, taxAmount untuk bill |
| `GET /open-items`, `/payments` | Daftar saldo; parameter to untuk cutoff posting/alokasi, kind/partyId pada open items |
| `POST /payments` | Staff/admin; kind, partyId, bankAccountId, controlAccountId, amount, postingDate, reference, description, idempotencyKey, optional allocations [{openItemId,amount}] |
| `POST /payments/:id/allocations` | Staff/admin; allocationDate dan allocations. Satu pasangan payment+item hanya satu kali; alokasi baru dapat memakai payment lain |
| `POST /credit-notes` | Admin; openItemId, amount (termasuk tax), taxAmount, reference, description, postingDate, idempotencyKey |
| `POST /transfers` | Staff/admin; fromAccountId, toAccountId, amount, postingDate, reference, description, idempotencyKey |
| `GET/POST /statements`, `GET /statements/:id` | Read: semua; import: staff/admin, CSV maksimal 500 baris dan 80k karakter |
| `POST /statement-lines/:id/match`, `/statement-lines/:id/unmatch` | Staff/admin; match memakai journalId dan lineIndex (zero-based), validasi akun dan nominal exact |
| `POST /statements/:id/reconcile` | Admin; seluruh bank rows matched, total statement dan ledger harus sesuai |
| `GET /periods`; `PUT /periods/:month` | Read: semua; write: admin, isLocked + reason |
| `GET /user-options`; `PUT/DELETE /access/:userId` | Admin; options hanya id/username; grant financeRole=staff/viewer atau revoke |
| `GET /audit` | Admin; 100 event terbaru, tidak ada mutation endpoint untuk audit |
| `GET/POST /taxes`, `POST /taxes/:id/preview` | Read/preview: semua; create: admin; konfigurasi immutable |
| `PUT /budgets` | Admin; accountId, amount, periodType monthly + month atau annual + year |
| `GET /planning`, `/template-options`; `POST /schedules` | Read: semua; template create: admin, name/startDate/endDate/templateJournalId |
| `POST /schedules/:id/generate` | Staff/admin; postingDate harus occurrence valid; menghasilkan draf |

Nominal input finance harus string, contoh `"10000000.00"`; JSON numbers ditolak. Jurnal manual tidak menerima akun receivable/payable agar subledger tidak dilangkahi. `cashFlowCategory` pada jurnal/pembayaran/transfer menerima operating/investing/financing/unclassified; default unclassified. Source snapshots menyimpan data legacy agar posted history tetap utuh walaupun dokumen operasional kemudian berubah. Source retry ditolak 409 tanpa membuat journal kedua.

## Menjalankan di staging

1. Siapkan MongoDB replica set dan backup database. Gunakan konfigurasi backend existing; jangan memindahkan secret ke git.
2. Dalam `backend`, jalankan `npm run migrate:finance`. Script menambahkan koleksi/index finance, menyiapkan workflow lock, dan memeriksa dukungan transaksi. Tidak ada penghapusan atau konversi data legacy.
3. Jalankan backend/frontend seperti biasa; buka `/finance` dengan akun admin ERP.
4. Pilih Daftar akun → Siapkan akun contoh PPP; tinjau mapping akun bersama akuntan sebelum posting nyata.
5. Buat jurnal saldo awal non-AR/AP, simpan draf, lalu posting. Untuk piutang/utang existing, rencanakan open-item migration dan cutover; jangan memposting semua dokumen lama tanpa rekonsiliasi pembayaran.
6. Posting satu invoice uji dengan akun piutang, penjualan, dan PPN keluaran. Coba partial payment dan cocokkan aging/register/neraca saldo.
7. Berikan finance staff/viewer melalui Pengaturan. Grant/revoke juga tersedia lewat API admin.

Script migrasi belum dijalankan pada database pengguna. Deployment, seed, dan cutover produksi belum dilakukan.

## Validasi dan batas verifikasi

- Tes unit exact money/rules/reporting dan service workflow memakai in-memory model doubles; tes HTTP menguji Bearer, finance grants, viewer/staff/admin boundaries, dan hostile Origin.
- Workflow tests mencakup posting invoice/bill, partial payments, uang muka dan later allocation, credit notes, locked period, bank match protection, annual budget distribution, monthly recurrence dan cash-flow reconciliation.
- Tes frontend mencakup exact currency formatting (termasuk nominal besar dan negatif di bawah Rp1), safe return URL/state, serta dictionary id/en.
- Tes database terpisah memeriksa rollback dan concurrent unique posting, hanya bila `FINANCE_TEST_MONGODB_URI` tersedia. Nama database wajib berakhiran `_finance_test`; tes tidak menggunakan `MONGODB_URI`. Tanpa variabel tersebut tes dilewati, bukan dianggap lulus.
- Jalankan `npm test` di backend dan `npm run test:finance` di frontend. Syntax checks untuk index/auth/finance dijalankan.
- Tes akhir backend: 114 tes, 113 lulus, 1 tes database dilewati; tes frontend: 7 lulus. Syntax checks dan diff whitespace checks lulus. Tes HTTP harus dapat mengakses loopback lokal; sandbox awal menghasilkan EACCES, kemudian seluruh tes lulus ketika dijalankan dengan akses lokal yang sesuai.
- Cache tipe rute lama `.next/dev/types` sempat menyebabkan error pada validator halaman supplier. Setelah hanya cache generated tersebut dibersihkan, `npm run build -- --webpack` dan perintah default `npm run build` (Turbopack) sama-sama lulus, termasuk kompilasi, TypeScript, dan generate 39 halaman. `npx tsc --noEmit --incremental false` juga lulus. Kode supplier tidak diubah; import generated route types di next-env.d.ts diperbarui oleh Next.
- UI diverifikasi secara read-only dalam sesi login lokal: saldo akun induk, register kelompok dengan subakun, expand split pada register/jurnal umum, dan nilai awal editor akun. Tidak ada simpan/posting/hapus data pengguna untuk pengujian. Alur mutasi dengan database staging nyata, integrasi transaksi MongoDB, beban data besar, dan UAT akuntansi belum diverifikasi. Endpoint reports/register dan beberapa list saat ini memproses data di memori; journal list sudah menggunakan pagination server.

## Pekerjaan berikutnya sebelum cutover produksi

1. Database integration/UAT, konsistensi snapshot laporan lintas request, source document freeze/versioning (terutama Pembelian), dan rekonsiliasi payment flags/kas existing dengan ledger baru.
2. Formal party statements, tax summary/reconciliation, comparison periods, PDF/XLSX, correction/refund workflows, dan approval policy lebih rinci.
3. Petty-cash evidence/attachments, cancel/edit statement imports dengan audit, outstanding bank items, jadwal background serta lifecycle template.
4. FX/historical rates, fixed assets/depreciation, multi-entity scoping, stock/COGS setelah kebijakan recognition disepakati.

Modul ini adalah implementasi awal bertahap yang dapat ditinjau dan diuji; belum dinyatakan setara seluruh fitur GnuCash atau siap cutover produksi.

## Penyempurnaan register mengikuti GnuCash

Referensi diperiksa kembali: [Account register / transactions](https://www.gnucash.org/docs/v5/C/gnucash-guide/chapter_txns.html) dan [Deleting an account](https://www.gnucash.org/docs/v5/C/gnucash-manual/acct-delete.html).

- Klik nama akun membuka register dengan baris input di bagian bawah tabel. Isi tanggal, referensi, keterangan, akun lawan (Transfer), dan salah satu sisi debit/kredit. Akun lawan otomatis menerima sisi kebalikannya. Contoh: register Beban Makan debit Rp100.000, Transfer Bank menghasilkan Dr Beban Makan / Cr Bank; input dari register Bank dengan kredit Rp100.000 dan Transfer Beban Makan menghasilkan jurnal yang sama.
- Tabel jurnal umum juga memiliki baris input: Dari adalah akun kredit, Ke adalah akun debit, dengan nominal positif. Akun yang sama pada kedua sisi ditolak. Transfer tidak terbatas pada bank/kas; akun posting nonkontrol dapat dipakai untuk jurnal dua split.
- Staf dapat menyimpan draf; admin dapat langsung posting setelah konfirmasi. Tautan jurnal tersedia pada notifikasi selesai, termasuk untuk draf yang belum mengubah saldo register. Jurnal multi-split tetap dibuat lewat form Jurnal baru. Entri posted tetap dikoreksi lewat reversal.
- Kolom Transfer pada register menampilkan akun lawan beserta tautan register. Transaksi multi-split diberi label dan tautan detail. Tabel jurnal umum menampilkan akun Dari/Ke yang dapat dibuka.
- `POST /api/finance/register-entries` memakai engine jurnal dan transaksi MongoDB yang sama; payload utama accountId, transferAccountId, debit, credit, postingDate, reference, description, idempotencyKey dan optional post. Posting langsung hanya diizinkan admin. Akun kelompok, inactive, receivable/payable dan lintas currency tidak diterima pada alur input manual.
- `DELETE /api/finance/accounts/:id` tersedia untuk admin, dengan konfirmasi UI dan audit. Penghapusan ditolak jika akun memiliki subakun atau direferensikan jurnal (termasuk draft/reversed), open item, pembayaran, rekening koran, baris bank, pajak, budget, atau template rutin. Penghapusan berlangsung dalam shared workflow transaction. Akun bersejarah tetap memakai Nonaktifkan; tidak ada cascade delete transaksi seperti opsi desktop GnuCash.

Ini memperkecil gap alur register, tetapi belum membuat seluruh ERP setara GnuCash. Batas fitur FX, aset tetap, refund, source-document lifecycle, dan rekonsiliasi lanjutan pada tabel di atas masih berlaku. Tidak ada jurnal nyata atau akun pengguna yang ditambah/dihapus untuk pengujian.

## Audit double-entry lanjutan

Audit read-only dilakukan terhadap seluruh jurnal tersimpan: jumlah split, keberadaan akun, minimal dua akun berbeda, arah setiap split, serta kesamaan total debit/kredit memakai BigInt. Snapshot saat pemeriksaan berisi tiga jurnal (satu posted, dua draft), semuanya seimbang; tidak ada catatan CashTransaction legacy. Hasil ini tidak membuktikan kesesuaian pemilihan akun atau substansi transaksi: jurnal berimbang masih dapat memakai akun atau arah yang keliru. Koreksi dokumen nyata memerlukan konfirmasi substansi, bukan penyesuaian otomatis agar saldo terlihat cocok.

Validasi minimal dua akun berbeda sekarang diterapkan pada engine jurnal. Model FinanceJournal juga memvalidasi struktur dan keseimbangan embedded splits pada create/save sebagai lapisan tambahan. Test coverage mencakup single-account, single-split, dan unbalanced model writes. Ini merupakan validasi aplikasi/Mongoose, bukan pengganti kontrol untuk akses langsung melalui raw MongoDB.

Tabel jurnal umum menampilkan akun kredit, akun debit, total debit dan total kredit secara eksplisit. Register menjelaskan bahwa hanya mutasi akun terpilih yang ditampilkan; referensi membuka pasangan lengkap. Draf belum memengaruhi saldo. Modul CashAccount/CashTransaction lama tetap merupakan catatan kas single-entry terpisah sampai migrasi/cutover dituntaskan.

## Acuan instalasi GnuCash lokal dan lifecycle jurnal web

Instalasi di `C:\Program Files (x86)\gnucash` diperiksa langsung. Register/ledger engine desktop disertakan sebagai `bin/libgnc-ledger-core.dll`, `libgnc-register-core.dll`, dan `libgnc-register-gnome.dll`; `share/guile/site/2.2/gnucash/engine.scm` mengikat modul engine native. Installer ini tidak berisi seluruh source C/C++ engine yang dapat langsung dipindahkan ke Next.js. Tidak ada kode GPL dari instalasi tersebut disalin ke implementasi ERP.

Panduan CHM yang benar-benar terpasang, `share/gnucash/help/C/gnucash-manual.chm`, dibaca melalui ekstraksi salinan ke direktori output yang diabaikan git. Bab lokal `ch06s06.html` menjelaskan edit/Enter/Split, `ch06s07.html` delete dengan konfirmasi, dan `ch06s08.html` Add Reversing Transaction. Yang terakhir menyarankan mempertahankan transaksi asli dan menambahkan reversal untuk pembukuan formal. Buku pengguna di D:\GnuCash hanya dibaca dan tidak diubah.

Perubahan web:

- Admin membuka referensi jurnal, memilih Edit draf jurnal, mengubah header/split lalu menyimpan. Hanya manual draft aktif yang dapat diedit. `PUT /api/finance/journals/:id` memerlukan revision yang sama dengan versi tersimpan. Perubahan split tetap harus balanced dan memakai akun posting aktif; periode tanggal asal dan baru harus terbuka. Snapshot sebelum edit tercatat dalam audit.
- Aksi Hapus draf tersedia pada tabel maupun detail. `DELETE /api/finance/journals/:id` memerlukan reason dan mengisi deletedAt/deletedBy/deletionReason. Seluruh header/split dan sourceKey tetap disimpan; default list menyembunyikannya. Tidak ada physical delete transaksi.
- Filter Daftar jurnal → Jurnal terhapus menggunakan `visibility=deleted` pada URL, lengkap dengan filter dan pagination existing. Pulihkan draf menjalankan `POST /api/finance/journals/:id/restore`, dengan alasan dan validasi akun/periode. Edit, delete dan restore meningkatkan revision agar editor lama tidak menimpa perubahan setelah restore.
- Draf yang sudah dipakai template rutin atau referensi keuangan dilindungi dari penghapusan. Archived journal tidak bisa diposting atau dipilih sebagai template baru; idempotency key tetap reserved.
- Jurnal posted menampilkan aksi Batalkan / reversal yang membuka detail dengan alasan dan tanggal pembalik. Posted tidak dapat diedit atau dihapus melalui endpoint draft. Dokumen bisnis tetap memakai credit note/refund workflow yang sesuai, bukan penghapusan manual.

Penghapusan dilakukan terhadap jurnal lengkap, bukan satu split; keduanya tetap berpasangan. Kebijakan ini lebih ketat daripada fitur desktop yang dapat menghapus transaksi/split. Targetnya adalah alur GnuCash di web dengan audit dan kontrol multi-user ERP. Belum seluruh fitur desktop dinyatakan setara; sisa gap pada tabel implementasi tetap berlaku. Tidak ada jurnal nyata pengguna yang diedit/dihapus untuk pengujian fitur ini.

## Pemeriksaan frontend desktop dan perbaikan hierarki/split

Frontend desktop diperiksa melalui jendela GnuCash lokal dan resource yang terpasang di `C:\Program Files (x86)\gnucash\share\gnucash\gtkbuilder`. File `gnc-plugin-page-register.glade` mendefinisikan dialog filter tanggal/status; `dialog-transfer.glade` dan `window-reconcile.glade` mendefinisikan form GTK lainnya. Grid register juga dibentuk oleh kode register/ledger C/C++. DLL berisi kode native hasil kompilasi, bukan halaman HTML/CSS yang dapat dimasukkan langsung ke Next.js. Resource dan perilaku desktop menjadi referensi implementasi web tersendiri; tidak ada dekompilasi atau penyalinan kode GPL ke aplikasi.

- Daftar akun memakai `totalBalance`: saldo debit-minus-kredit akun dan semua keturunannya, dengan tanda menurut normal balance akun induk. `opening`, `debit`, `credit`, `closing`, dan `normalBalance` tetap saldo langsung setiap akun agar neraca saldo, neraca, laba rugi, dan arus kas tidak menghitung anak dua kali. Akun kontra tetap bernilai negatif; seluruh penjumlahan menggunakan BigInt.
- Membuka akun kelompok otomatis membawa `includeChildren=true`; checkbox Sertakan subakun juga tersedia untuk akun lain. Opsi disimpan di URL bersama filter, pagination, dan return URL. Backend memilih semua keturunan, termasuk akun nonaktif yang memiliki riwayat. Register mencantumkan accountId setiap split dan menghitung saldo awal/berjalan/akhir atas cakupan yang dipilih. Transfer internal antarsubakun memberi perubahan bersih nol.
- Tombol Buka split pada jurnal maupun register memperlihatkan semua baris akun, memo, debit, kredit, dan total jurnal di bawah baris transaksi. Register menerima seluruh splits dari backend; rincian tidak dibatasi oleh pagination jurnal umum. Tautan setiap akun membuka register terkait. Form multi-split dan edit draf yang sudah ada tetap dipakai untuk perubahan.
- Edit akun tersedia bagi admin dari Daftar akun. `PATCH /accounts/:id` menerima code, name, description dan/atau isActive. Snapshot sebelum/sesudah dicatat dalam audit; ID, tipe, currency, parent, dan splits historis tidak diubah oleh form ini. Kode duplikat menghasilkan pesan khusus. Aktivasi anak memerlukan induk aktif; nonaktif ditolak selama ada anak aktif atau draf aktif. Draf arsip tidak menahan nonaktif akun, tetapi restore draf tetap memvalidasi akun aktif.
- Judul dialog jurnal kini mengikuti ID pada URL selama loading, sehingga tidak berkedip menampilkan key i18n dari potongan ID.

Tes tambahan memeriksa hierarki tiga tingkat, exact large values, contra balance, transfer internal, opening/cutoff register, semua split dan memo, cyclic hierarchy, perlindungan identitas akun, audit failure, dan batas akses edit akun. Pengujian tidak mengubah buku GnuCash maupun jurnal pengguna.

Validasi akhir batch ini: backend 113 lulus/1 integrasi database dilewati, frontend 3 lulus, TypeScript dan ESLint pada file Finance yang diubah lulus, serta build produksi default Next.js berhasil menghasilkan 39 halaman. Server preview lokal dimuat ulang dari build ini pada port 3000; health backend port 5000 menunjukkan database connected. Tidak ada commit/push atau migrasi database yang dilakukan.

Ini memperbaiki perilaku inti akun/register di web; cakupan tersisa seperti FX, aset tetap, rekonsiliasi outstanding, party statements, refund, scheduler background, serta PDF/XLSX tetap tercatat pada matriks dan pekerjaan sebelum cutover di atas.

## Perbaikan tombol hapus draf pada in-app browser

Kegagalan direproduksi langsung: klik Hapus draf menghasilkan console error `prompt() is not supported.` di browser aplikasi. Handler berhenti sebelum request DELETE, sehingga backend tidak menerima penghapusan. Verifikasi tombol terlihat pada pemeriksaan sebelumnya belum menguji interaksi ini.

Hapus/pulihkan sekarang memakai ConfirmationModal existing dengan field alasan, identitas jurnal, konfirmasi eksplisit, dan tombol Batal. Tidak memakai native prompt. Alasan kosong ditolak; tombol dinonaktifkan selama request; respons gagal mempertahankan dialog dan menampilkan pesan backend. Penambahan children/confirmDisabled pada shared modal bersifat opsional sehingga pemakai modal lain tetap kompatibel.

Fokus awal tombol Batal hanya dijalankan ketika modal dibuka, terpisah dari listener Escape. Perubahan isi alasan tidak memindahkan fokus dari textarea. Callback pembatalan Finance juga distabilkan selama status busy tidak berubah.

Tes regresi frontend menjalankan handler dengan native prompt yang sengaja melempar error. Membuka/membatalkan tidak mengirim mutasi; konfirmasi mengirim DELETE untuk jurnal terpilih dengan alasan trimmed; pemulihan memakai POST /restore; respons gagal tetap menampilkan dialog dan pesan error. Data transaksi pengguna tidak dihapus untuk pengujian.

Build final, TypeScript, dan 5 tes frontend lulus. Browser lokal memverifikasi modal muncul, alasan kosong menonaktifkan konfirmasi, pengetikan lengkap mempertahankan fokus textarea, dan Escape/Batal menutup dialog tanpa mutasi; console tidak menunjukkan error. Pengiriman DELETE diuji melalui handler dengan callback fixture, bukan penghapusan jurnal nyata pengguna. Server preview dimuat ulang dengan build final.

## Audit UI/UX dan perombakan antarmuka web

Arahan terbaru pengguna mengganti acuan tampilan desktop GnuCash dengan pola aplikasi web. Identitas PPP, fondasi Style A, engine jurnal, hak akses, dan kontrak API dipertahankan. Acuan produk yang dibaca: [Xero homepage](https://central.xero.com/0/article/Your-Xero-dashboard) untuk ringkasan kas, tagihan, dan tindak lanjut; [Stripe reporting](https://docs.stripe.com/stripe-reports) untuk pemisahan ringkasan, filter periode, dan rincian laporan. Implementasi merupakan desain PPP sendiri, bukan penyalinan UI produk tersebut.

| Prioritas | Masalah yang ditemukan | Perbaikan |
| --- | --- | --- |
| Utama | Tabel spreadsheet global memaksa font kecil, garis penuh, dan lebar input pada semua halaman | CSS khusus Finance: data 14px, pemisah horizontal, nominal tabular, label status berikon, tautan yang terbaca pada tema gelap |
| Utama | Sembilan tab setara dan aksi berulang menyulitkan orientasi | Header kontekstual, satu aksi utama per halaman, navigasi desktop berkelompok dan pemilih halaman pada ponsel |
| Utama | Ringkasan menonjolkan akun neraca tanpa konteks kerja harian | Kartu kas/bank, piutang, utang, laba; jurnal terbaru; tagihan lewat jatuh tempo; aksi penerimaan/pembayaran/impor |
| Utama | Aksi tindak lanjut tidak membawa konteks | Klik tagihan lewat jatuh tempo membuka AR/AP dengan aging=overdue; filter dan ringkasan hasil tetap terlihat |
| Utama | Input tabel selalu terbuka sehingga daftar melebar dan sulit dipindai | Entri cepat dua akun menjadi panel terpisah yang dibuka eksplisit; referensi/keterangan dan arah akun digabung secara visual, debit/kredit tetap eksplisit |
| Utama | Konfirmasi native tidak konsisten dengan browser aplikasi | Seluruh confirm Finance memakai modal aplikasi; hapus/pulihkan tetap meminta alasan; form memperingatkan perubahan yang belum disimpan |
| Menengah | Semua filter selalu tampil dan pencarian memicu reload tiap huruf | Filter kontekstual, preset periode, chip filter aktif, reset, debounce 300ms; daftar lama tetap tampil dalam status pembaruan |
| Menengah | Aksi akun berulang memenuhi tabel dan penghapusan terlalu menonjol | Ikon edit/status/hapus berlabel aksesibilitas, konfirmasi sebelum mutasi, struktur akun dapat dibuka/tutup |
| Menengah | Saldo kas hanya tersedia setelah membuka register | Kartu akun kas/bank pada halaman Bank & kas, dengan tautan langsung ke mutasi |
| Menengah | Form memuat petunjuk teknis panjang dan tombol akhir kurang jelas | Petunjuk dapat dibuka saat dibutuhkan; footer Batal/Simpan; judul dialog tetap terlihat |

State URL mencakup aging (semua/lewat/belum jatuh tempo) dan collapsedAccounts selain filter tanggal, pencarian, akun, visibility, pagination, detail dan return URL sebelumnya. Browser Back/Forward/reload serta penutupan detail tetap menggunakan helper shared. Grafik arus kas hanya menampilkan nilai bersih kategori yang benar-benar tersedia; tidak ada grafik tren atau persentase pertumbuhan rekaan.

Dari sudut pengelolaan produk, pekerjaan lanjutan yang perlu direncanakan setelah UAT adalah menyatukan arah menu Finance lama/baru setelah cutover data, membuat saved views dan pengaturan kolom, membangun drill-down aging yang lebih rinci, membandingkan periode berdasarkan data nyata, serta menyelaraskan approval/attachments dengan proses tim. Ini merupakan backlog produk, bukan tombol atau fitur palsu pada UI saat ini.

Perubahan sesi ini berfokus pada presentasi dan alur interaksi. Tidak ada jurnal, akun, pembayaran, atau rekening koran pengguna yang ditambah/diubah/dihapus untuk pengujian. Tes frontend mencakup dictionary id/en, exact money, return URL, konfirmasi draf, dan preset bulan termasuk pergantian tahun/tahun kabisat. Pemeriksaan mutasi akuntansi dan UAT tetap terpisah dari pemeriksaan UI.

Pemeriksaan browser mencakup tema terang/gelap, desktop 1280px dan ponsel 390px, navigasi, panel entri cepat, rincian split, pembatalan form kotor, konfirmasi akun yang dibatalkan, serta tautan aging=overdue. Tabel jurnal muat dalam kontainer desktop tanpa scroll horizontal pada data yang diperiksa; seluruh halaman ponsel tidak overflow horizontal. Tema awal dipulihkan setelah pengujian. Fokus awal dan siklus Tab pada dialog dikelola oleh hook bersama; tes regresi memastikan dialog induk tidak mengambil fokus dari konfirmasi di atasnya. Default klasifikasi jurnal baru dan format total form disamakan dengan entri cepat/locale aktif.

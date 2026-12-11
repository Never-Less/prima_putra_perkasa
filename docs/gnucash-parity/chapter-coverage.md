# Cakupan Guide dan Manual per bab

Ini adalah peta penelusuran, bukan bukti semua variasi setiap bab sudah diuji. Semua 18 bab Guide dan 11 bab Manual masuk inventaris; beberapa bab berisi konsep, instalasi, bantuan atau format file, sehingga padanannya di web berbeda dari dialog desktop.

| Sumber lokal | Bab | Kelompok workflow | Perlakuan |
| --- | --- | --- | --- |
| `guide:ch01.html` | Chapter�1.�Overview | TOOLS, PREF | Konsep, help, instalasi dan input desktop dipetakan ke bantuan/onboarding serta akses web; bukan transaksi ledger tambahan. |
| `guide:ch02.html` | Chapter�2.�The Basics | BOOK, ACCT, REG | Workflow/behavior dirinci dalam matriks dan skenario. |
| `guide:ch03.html` | Chapter�3.�Importing Data into GnuCash | IO | Workflow/behavior dirinci dalam matriks dan skenario. |
| `guide:ch04.html` | Chapter�4.�Configuring GnuCash | PREF | Workflow/behavior dirinci dalam matriks dan skenario. |
| `guide:ch05.html` | Chapter�5.�Checkbook | REG, REC | Workflow/behavior dirinci dalam matriks dan skenario. |
| `guide:ch06.html` | Chapter�6.�Expense Accounts | ACCT, REG | Workflow/behavior dirinci dalam matriks dan skenario. |
| `guide:ch07.html` | Chapter�7.�Credit Cards | ACCT, REG, REC | Workflow/behavior dirinci dalam matriks dan skenario. |
| `guide:ch08.html` | Chapter�8.�Loans | LOAN, REC | Workflow/behavior dirinci dalam matriks dan skenario. |
| `guide:ch09.html` | Chapter�9.�Investments | SEC, FX | Workflow/behavior dirinci dalam matriks dan skenario. |
| `guide:ch10.html` | Chapter�10.�Reports | RPT | Workflow/behavior dirinci dalam matriks dan skenario. |
| `guide:ch11.html` | Chapter�11.�Capital Gains | SEC, LOAN, RPT | Workflow/behavior dirinci dalam matriks dan skenario. |
| `guide:ch12.html` | Chapter�12.�Multiple Currencies | FX, SEC | Workflow/behavior dirinci dalam matriks dan skenario. |
| `guide:ch13.html` | Chapter�13.�Business Features | BIZ, EMP | Workflow/behavior dirinci dalam matriks dan skenario. |
| `guide:ch14.html` | Chapter�14.�Budgets | BUD | Workflow/behavior dirinci dalam matriks dan skenario. |
| `guide:ch15.html` | Chapter�15.�Other Assets | LOAN, ACCT | Workflow/behavior dirinci dalam matriks dan skenario. |
| `guide:ch16.html` | Chapter�16.�Depreciation | LOAN | Workflow/behavior dirinci dalam matriks dan skenario. |
| `guide:ch17.html` | Chapter�17.�Python Bindings | TOOLS | Padanan API/CLI terotorisasi; Python bindings native bukan otomatis tersedia pada server. |
| `guide:ch18.html` | Chapter�18.�Importing Business Data | IO | Workflow/behavior dirinci dalam matriks dan skenario. |
| `manual:ch01.html` | Chapter�1.�Introduction to GnuCash | TOOLS | Konsep, help, instalasi dan input desktop dipetakan ke bantuan/onboarding serta akses web; bukan transaksi ledger tambahan. |
| `manual:ch02.html` | Chapter�2.�Using This Document & Getting Help | TOOLS, PREF | Konsep, help, instalasi dan input desktop dipetakan ke bantuan/onboarding serta akses web; bukan transaksi ledger tambahan. |
| `manual:ch03.html` | Chapter�3.�Getting Started | BOOK, IO, TOOLS | Workflow/behavior dirinci dalam matriks dan skenario. |
| `manual:ch04.html` | Chapter�4.�GnuCash Windows & Menus | ACCT, REG, REC, SCHED, BUD, BIZ, RPT | Workflow/behavior dirinci dalam matriks dan skenario. |
| `manual:ch05.html` | Chapter�5.�Setting Up, Editing & Working with Accounts | ACCT, REC | Workflow/behavior dirinci dalam matriks dan skenario. |
| `manual:ch06.html` | Chapter�6.�Common Transaction Operations | REG, FX, SCHED, IO, TOOLS | Workflow/behavior dirinci dalam matriks dan skenario. |
| `manual:ch07.html` | Chapter�7.�Business Features | BIZ, EMP | Workflow/behavior dirinci dalam matriks dan skenario. |
| `manual:ch08.html` | Chapter�8.�Tools & Assistants | TOOLS, SCHED, SEC, FX, LOAN | Workflow/behavior dirinci dalam matriks dan skenario. |
| `manual:ch09.html` | Chapter�9.�Reports And Charts | RPT | Workflow/behavior dirinci dalam matriks dan skenario. |
| `manual:ch10.html` | Chapter�10.�Customizing GnuCash | BOOK, PREF, RPT | Workflow/behavior dirinci dalam matriks dan skenario. |
| `manual:ch11.html` | Chapter�11.�Setting Up the Quote Retrieval | FX, TOOLS | Dependensi Finance::Quote/provider, konfigurasi dan pengujian gagal/timeout; berbeda dari pencatatan transaksi. |

## Lampiran dan bagian non-transaksi

- Guide Appendix A: migrasi/import/conversion XML → BOOK-04/10 dan IO.
- Guide Appendix B: check format, import mapping, stylesheet/format auxiliary → TOOLS-06, REG-22, RPT-12.
- License, authors dan metadata penerbitan tetap menjadi referensi dokumentasi; bukan fitur finansial yang diberi status selesai.
- Preface, figures dan tables tetap tercatat dalam reference-index.json agar tidak hilang dari penelusuran. Tidak dihitung sebagai workflow tersendiri.

## Cara memakai peta

Mulai dari bab → pilih kelompok pada [matriks](workflow-matrix.md) → buka referensi spesifik per item dalam CHM yang diinstal → konfirmasi dialog/engine pada buku latihan → jalankan skenario desktop dan web. Untuk bagian yang belum diuji, pertahankan status verifikasi pending; cakupan indeks tidak menggantikan pembuktian perilaku.

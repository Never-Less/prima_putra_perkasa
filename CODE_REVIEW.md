# Panduan review kode

Gunakan panduan ini saat mereview perubahan di `prima_putra_perkasa`. Mulai dari diff, baca fungsi yang memanggil kode tersebut, lalu cari implementasi serupa dengan `rg`. Gunakan [AGENTS.md](./AGENTS.md) sebagai acuan kontrak frontend dan backend.

## Cari pengulangan yang layak disederhanakan

| Pola yang ditemukan | Pertanyaan untuk reviewer |
| --- | --- |
| Aturan bisnis disalin ke beberapa fungsi | Jika aturan berubah, lokasi mana saja yang harus ikut diedit? Bandingkan masukan, pembulatan, nilai bawaan, dan hasilnya sebelum mengusulkan satu fungsi bersama. |
| Beberapa cabang mengulang langkah yang sama | Bisakah bagian yang sama dikerjakan sekali, dengan perbedaan tiap cabang tetap terlihat jelas? |
| Koleksi yang sama ditelusuri berulang kali | Apakah setiap iterasi mencari item dengan kunci yang sama? Untuk daftar besar, pertimbangkan indeks `Map`. Periksa urutan hasil dan perilaku ketika kunci muncul lebih dari sekali. |
| Blok JSX atau konfigurasi kolom disalin | Jika hanya label dan nilainya yang berbeda, bisakah daftar data dirender dengan satu komponen? Periksa variasi tata letak yang memang dibutuhkan tiap pelanggan. |
| Suatu fitur membuat helper yang mirip dengan helper proyek | Periksa pemanggil helper yang sudah ada. Contohnya, export nominal dapat memakai `ExportCurrencyValue`, dan halaman daftar dapat memakai helper state URL yang dipakai halaman sejenis. |

Usulkan penggabungan ketika kedua lokasi menjalankan aturan yang sama dan perlu berubah bersama. Jika penyatuan membutuhkan banyak flag untuk membedakan perilaku, cari bagian yang lebih kecil yang benar-benar sama. Pertahankan dua alur terpisah jika masing-masing mewakili aturan bisnis yang berbeda.

## Periksa dampak perubahan

- **Frontend.** Telusuri alur yang akan dilewati pengguna. Misalnya, setelah menyederhanakan filter, buka detail lalu kembali dan periksa apakah filter, urutan, serta nomor halaman pulih dari URL.
- **Backend.** Saat menemukan kemiripan antara route create dan update, periksa arti field yang tidak dikirim. Nilai bawaan yang tepat untuk create dapat menimpa data lama saat update. Cocokkan juga respons dan status HTTP yang diandalkan pemanggil.
- **Export invoice.** Periksa apakah pengukuran halaman dan hasil cetak memakai komponen, data, lebar kolom, dan jarak yang sama. Uji nama barang beberapa baris tepat di batas halaman. Pastikan teks terlihat utuh dan setiap barang muncul sekali pada PDF.

## Tulis temuan yang bisa ditindaklanjuti

Urutkan temuan berdasarkan dampaknya. Dahulukan hasil yang salah, data yang berubah, atau konten yang terpotong, kemudian peluang untuk mempermudah pemeliharaan. Untuk setiap temuan, sertakan:

1. **Lokasi.** Sebutkan file dan fungsi atau baris. Untuk duplikasi, tunjukkan kedua lokasi.
2. **Dampak.** Jelaskan kondisi yang memicu masalah atau perubahan yang saat ini harus dilakukan di beberapa tempat.
3. **Usulan.** Jelaskan perubahan terkecil yang menyelesaikannya dan perilaku yang perlu dipertahankan.
4. **Verifikasi.** Berikan satu skenario konkret beserta hasil yang diharapkan. Bedakan pemeriksaan yang sudah dijalankan dari yang masih berupa usulan.

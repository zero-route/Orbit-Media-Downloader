# Orbit Media Downloader

> **Orbit adalah web media downloader yang dibuat untuk mengurangi
> ketergantungan terhadap aplikasi downloader pihak ketiga yang dipenuhi
> iklan.** Proyek ini menyediakan satu antarmuka web untuk memproses
> tautan media dari sejumlah platform, melihat informasi media, dan
> mengambil file yang tersedia tanpa harus memasang aplikasi downloader
> tambahan.

------------------------------------------------------------------------

## Daftar Isi

-   [Gambaran Umum](#gambaran-umum)
-   [Tujuan dan Masalah yang Diatasi](#tujuan-dan-masalah-yang-diatasi)
-   [Platform yang Didukung](#platform-yang-didukung)
-   [Fitur dan Alur Penggunaan](#fitur-dan-alur-penggunaan)
-   [Arsitektur Sistem](#arsitektur-sistem)
-   [Struktur Direktori](#struktur-direktori)
-   [Framework dan Teknologi](#framework-dan-teknologi)
-   [Format Data dan File Media](#format-data-dan-file-media)
-   [API Internal](#api-internal)
-   [Konfigurasi Lingkungan](#konfigurasi-lingkungan)
-   [Deployment](#deployment)
-   [Keamanan dan Privasi](#keamanan-dan-privasi)
-   [Batasan dan Hal yang Perlu
    Diperhatikan](#batasan-dan-hal-yang-perlu-diperhatikan)
-   [Pengembangan Selanjutnya](#pengembangan-selanjutnya)
-   [Lisensi dan Penggunaan yang Bertanggung
    Jawab](#lisensi-dan-penggunaan-yang-bertanggung-jawab)

------------------------------------------------------------------------

## Gambaran Umum

**Orbit Media Downloader** adalah aplikasi web berbasis Next.js yang
menerima URL atau tautan media dari platform tertentu, mengenali
platform asal, meminta data media melalui provider yang sesuai, lalu
menampilkan hasilnya kepada pengguna.

Pengguna tidak perlu mencari aplikasi downloader yang berbeda untuk
setiap platform. Alur utamanya cukup sederhana:

1.  Salin tautan postingan atau media.
2.  Tempel tautan ke kolom Orbit.
3.  Orbit mendeteksi platform dan memproses tautan.
4.  Informasi media dan pilihan file yang tersedia ditampilkan.
5.  Pengguna memilih media yang ingin diakses atau diunduh.

Aplikasi menggunakan pendekatan **frontend dan backend dalam satu proyek
Next.js**. Antarmuka berjalan di sisi browser, sedangkan pemrosesan URL,
pengambilan metadata, validasi tautan, dan penyajian file dilakukan
melalui route API di server.

Orbit bukan platform penyimpanan media permanen. Aplikasi bertindak
sebagai perantara untuk mengambil dan menyajikan media yang tersedia
dari sumber asal atau provider yang terhubung.

## Tujuan dan Masalah yang Diatasi

### Latar belakang

Banyak pengguna mengandalkan aplikasi downloader pihak ketiga untuk
menyimpan video, foto, atau audio dari media sosial. Sebagian aplikasi
semacam itu menampilkan iklan berlebihan, pop-up, pengalihan halaman,
atau meminta izin yang tidak selalu relevan dengan fungsi utamanya.

Orbit dibuat dengan tujuan menyediakan alternatif yang lebih ringkas dan
mudah diakses melalui browser.

### Masalah yang ingin dikurangi

-   **Ketergantungan pada APK downloader:** pengguna tidak harus
    memasang aplikasi khusus hanya untuk mengambil media.
-   **Iklan yang mengganggu:** pengalaman utama Orbit berfokus pada
    input tautan dan hasil media, bukan alur iklan yang menghalangi
    penggunaan.
-   **Fragmentasi layanan:** satu antarmuka menangani beberapa platform
    yang didukung.
-   **Langkah penggunaan yang berulang:** deteksi tautan dan pemrosesan
    otomatis mengurangi langkah manual.
-   **Kontrol dan pengembangan:** karena kode aplikasi dikelola sendiri,
    fitur, antarmuka, dan kebijakan teknis dapat dikembangkan sesuai
    kebutuhan.

### Prinsip produk

1.  **Sederhana:** tempel tautan, proses, pilih hasil.
2.  **Berbasis web:** dapat dibuka dari browser tanpa instalasi APK.
3.  **Terpusat:** satu antarmuka untuk beberapa sumber media.
4.  **Terukur:** proses backend dipisah menjadi route dan provider agar
    lebih mudah dirawat.
5.  **Bertanggung jawab:** pengguna tetap harus menghormati hak cipta,
    privasi, dan ketentuan platform sumber.

> Catatan: tujuan mengurangi iklan tidak otomatis berarti seluruh rantai
> layanan bebas pelacakan atau bebas ketergantungan pihak ketiga. Orbit
> masih menggunakan layanan/provider eksternal untuk sebagian proses
> pengambilan data. Periksa konfigurasi deployment dan provider sebelum
> membuat klaim privasi yang lebih luas.

## Platform yang Didukung

Daftar platform pada modul deteksi URL dan registry provider saat ini
mencakup:

  Platform      Identifikasi domain pada kode                    Provider
  ------------- ------------------------------------------------ ----------
  TikTok        `tiktok.com`, `vt.tiktok.com`, `vm.tiktok.com`   Tersedia
  Instagram     `instagram.com`, `instagr.am`                    Tersedia
  YouTube       `youtube.com`, `youtu.be`                        Tersedia
  X / Twitter   `x.com`, `twitter.com`                           Tersedia
  Threads       `threads.net`, `threads.com`                     Tersedia
  Pinterest     domain Pinterest dan `pin.it`                    Tersedia
  Spotify       `spotify.com`, `spotify.link`                    Tersedia

Deteksi domain dan keberadaan provider di registry tidak menjamin setiap
jenis postingan, URL privat, wilayah, atau format media selalu dapat
diproses. Keberhasilan tetap bergantung pada ketersediaan sumber,
provider, dan aturan platform terkait.

## Fitur dan Alur Penggunaan

### 1. Deteksi tautan otomatis

Modul `lib/detect/detect.ts` mengekstrak URL dari teks yang ditempelkan,
memvalidasi protokol HTTP/HTTPS, lalu mencocokkan hostname dengan daftar
platform. Tautan pendek tertentu juga dikenali.

Pada halaman utama, proses resolusi dipicu otomatis setelah input
dikenali. Terdapat jeda singkat (*debounce*) agar aplikasi tidak
memanggil API untuk setiap perubahan karakter.

### 2. Pengambilan metadata media

Route `/api/resolve` meneruskan URL yang sudah dikenali ke provider
platform. Hasilnya menggunakan struktur data bersama, sehingga komponen
antarmuka tidak perlu memahami format respons berbeda dari setiap
provider.

Data yang dapat direpresentasikan antara lain:

-   platform dan jenis media;
-   URL sumber dan ID postingan;
-   caption;
-   nama, username, avatar, dan profil kreator;
-   statistik seperti likes, komentar, share, views, saves, atau
    reposts;
-   durasi;
-   cover media;
-   daftar pilihan video/quality;
-   daftar foto;
-   audio;
-   tautan slideshow atau embed jika tersedia.

Tidak semua field selalu tersedia untuk setiap platform.

### 3. Pengambilan detail tambahan

Sebagian provider dapat memberikan detail tambahan secara terpisah. Hook
`useDetails` meminta `/api/details`, lalu hasilnya digabungkan dengan
data utama melalui `mergeDetails`. Pemisahan ini memungkinkan informasi
tambahan dimuat tanpa harus mengulang seluruh proses resolusi.

### 4. Hasil dan status proses

Antarmuka memiliki status `idle`, `loading`, `ready`, dan `error`. Saat
proses berjalan, pengguna melihat skeleton/loading. Jika tautan tidak
didukung atau terjadi kegagalan, aplikasi menampilkan pesan kesalahan
dan opsi mencoba kembali.

### 5. Pengunduhan media

Route `/api/download` mengambil media dari URL yang telah ditandatangani
dan divalidasi. Route ini meneruskan konten media sebagai stream,
mempertahankan informasi tipe konten dan dukungan byte range jika
tersedia, serta dapat mengirim file sebagai unduhan dengan nama file
yang dibersihkan.

### 6. Konversi audio MP3

Route `/api/mp3` menggunakan modul pemrosesan MP3 dan `ffmpeg-static`.
Data permintaan diverifikasi sebelum audio diproses. Hasil dikirim
sebagai `audio/mpeg`.

### 7. Pembuatan video slideshow

Route `/api/slideshow` mengambil foto dan audio dari postingan TikTok
yang sesuai, lalu membuat video slideshow. Hasil dikirim sebagai
`video/mp4`. Proses ini membutuhkan sumber foto dan audio yang masih
tersedia.

### 8. Clipboard

Hook `useClipboard` digunakan untuk membantu membaca teks tautan dari
clipboard browser. Dukungan clipboard dapat bergantung pada browser,
izin, dan konteks keamanan halaman.

------------------------------------------------------------------------

## Arsitektur Sistem

Orbit menggunakan pola **Next.js App Router dengan API routes di sisi
server**. Secara konseptual, alur sistemnya:

``` text
┌──────────────────────────────┐
│        Pengguna / Browser    │
│  Tempel URL dan lihat hasil  │
└──────────────┬───────────────┘
               │
               ▼
┌──────────────────────────────┐
│       Frontend Next.js       │
│ app/page.tsx                 │
│ React components dan hooks   │
└──────────────┬───────────────┘
               │ HTTP request
               ▼
┌──────────────────────────────┐
│       Next.js API Routes     │
│ /api/resolve                 │
│ /api/details                 │
│ /api/download                │
│ /api/mp3                     │
│ /api/slideshow               │
└──────────────┬───────────────┘
               │
               ▼
┌──────────────────────────────┐
│       Core / Business Logic  │
│ URL detection                │
│ Provider registry            │
│ Validation dan signing       │
│ Media rendering              │
└──────────────┬───────────────┘
               │
               ▼
┌──────────────────────────────┐
│ Provider / Sumber Eksternal  │
│ TikTok, Instagram, YouTube,   │
│ X, Threads, Pinterest, Spotify│
│ dan layanan API terkait      │
└──────────────┬───────────────┘
               │
               ▼
┌──────────────────────────────┐
│ Normalisasi hasil media      │
│ Metadata, foto, video, audio  │
└──────────────┬───────────────┘
               │
               ▼
┌──────────────────────────────┐
│ Browser menerima hasil       │
│ Preview / akses / unduh file │
└──────────────────────────────┘
```

### Lapisan frontend

Folder `app/`, `components/`, `hooks/`, dan `styles/` membentuk
pengalaman pengguna.

-   `app/page.tsx` menjadi halaman utama dan mengatur state input serta
    hasil.
-   Komponen UI menangani bagian visual seperti kolom URL, hero,
    platform, alert, skeleton, dan kartu hasil.
-   Hooks memisahkan logika clipboard, resolusi media, dan detail
    tambahan dari komponen halaman.

### Lapisan API

Folder `app/api/` menyediakan endpoint server. Frontend tidak perlu
berkomunikasi langsung dengan setiap provider platform; frontend cukup
memanggil endpoint Orbit.

### Lapisan provider

Folder `lib/providers/` menyimpan adapter/provider tiap platform dan
registry untuk memilih provider berdasarkan platform yang terdeteksi.

Pola provider membuat format keluaran lebih konsisten. Tipe bersama
didefinisikan pada `lib/providers/types.ts`, termasuk `MediaResult`,
`Quality`, `Photo`, `AudioTrack`, dan respons API.

### Lapisan pemrosesan media

Folder `lib/mp3/`, `lib/slideshow/`, dan `lib/media/` mendukung
pemrosesan atau penyajian media. `ffmpeg-static` disediakan sebagai
dependensi untuk kebutuhan FFmpeg pada endpoint tertentu.

### Alasan pemisahan ini

Pemisahan frontend, API, provider, dan pemrosesan media membantu:

-   menambah atau memperbarui integrasi platform tanpa mengubah seluruh
    UI;
-   menormalisasi data dari sumber berbeda;
-   menguji endpoint dan provider secara terpisah;
-   membatasi proses server yang membutuhkan secret;
-   memudahkan penanganan error dan perubahan format media.

## Struktur Direktori

Struktur tingkat atas yang terlihat pada repository:

``` text
Orbit-Media-Downloader/
├── app/
│   ├── api/
│   │   ├── resolve/
│   │   ├── details/
│   │   ├── download/
│   │   ├── mp3/
│   │   └── slideshow/
│   ├── page.tsx
│   ├── layout.tsx
│   └── globals.css
├── components/
├── hooks/
│   ├── useClipboard.ts
│   ├── useDetails.ts
│   └── useResolve.ts
├── lib/
│   ├── detect/
│   ├── providers/
│   ├── media/
│   ├── mp3/
│   ├── slideshow/
│   ├── sign/
│   └── errors/
├── public/
├── styles/
├── .gitignore
├── env.example
├── next.config.ts
├── package.json
├── tsconfig.json
└── vercel.json
```

Catatan: direktori di atas merangkum struktur tingkat atas dan modul
yang dirujuk oleh source code. Isi subfolder dapat berkembang mengikuti
perubahan branch.

### Peran direktori

  -----------------------------------------------------------------------
  Direktori / file                    Tanggung jawab
  ----------------------------------- -----------------------------------
  `app/`                              Halaman, layout, styling global,
                                      dan API routes Next.js

  `app/api/`                          Endpoint backend untuk resolusi,
                                      detail, download, MP3, dan
                                      slideshow

  `components/`                       Komponen antarmuka yang dapat
                                      digunakan ulang

  `hooks/`                            State dan logika interaksi frontend

  `lib/detect/`                       Ekstraksi dan deteksi URL serta
                                      platform

  `lib/providers/`                    Adapter provider dan tipe data
                                      media bersama

  `lib/media/`                        Utilitas media, varian gambar, dan
                                      validasi host

  `lib/mp3/`                          Logika rendering/konversi MP3

  `lib/slideshow/`                    Logika pembuatan slideshow

  `lib/sign/`                         Penandatanganan dan verifikasi URL
                                      sementara

  `public/`                           Aset statis seperti logo

  `styles/`                           File styling tambahan

  `env.example`                       Contoh variabel lingkungan

  `next.config.ts`                    Konfigurasi Next.js dan pelacakan
                                      dependensi FFmpeg

  `vercel.json`                       Konfigurasi deployment Vercel
  -----------------------------------------------------------------------

## Framework dan Teknologi

  -----------------------------------------------------------------------
  Teknologi                           Peran
  ----------------------------------- -----------------------------------
  **Next.js 15**                      Framework web, routing, rendering,
                                      dan API server

  **React 19**                        Library UI dan pengelolaan state
                                      komponen

  **TypeScript 5.8**                  Tipe data dan pemeriksaan kode

  **Node.js runtime**                 Menjalankan API routes yang
                                      membutuhkan proses server

  **FFmpeg (`ffmpeg-static`)**        Pemrosesan audio/video untuk fitur
                                      MP3 dan slideshow

  **CSS**                             Styling antarmuka melalui
                                      stylesheet aplikasi

  **Vercel**                          Target konfigurasi deployment yang
                                      disediakan repository
  -----------------------------------------------------------------------

Font yang dimuat pada layout adalah **Space Grotesk** dan **JetBrains
Mono** dari Google Fonts.

### Dependensi utama dari `package.json`

-   `next`: `^15.5.0`
-   `react`: `^19.1.0`
-   `react-dom`: `^19.1.0`
-   `ffmpeg-static`: `^5.2.0`
-   `typescript`: `^5.8.0`

Repository juga menggunakan tipe pengembangan untuk Node.js dan React.

## Format Data dan File Media

Bagian ini membedakan format data internal aplikasi, format file sumber,
dan format hasil keluaran.

### Format data internal

Data media dinormalisasi ke tipe TypeScript:

-   `MediaResult`: objek hasil utama;
-   `Quality`: pilihan kualitas/varian video;
-   `Photo`: informasi foto atau item visual;
-   `AudioTrack`: informasi audio;
-   `Author`: identitas kreator;
-   `Stats`: statistik postingan;
-   `ResolveResponse` dan `DetailsResponse`: bentuk respons endpoint.

Format pertukaran data API menggunakan **JSON**. Metadata media dapat
berisi URL, teks, angka, boolean, dan array objek.

### Format file media

Route download mengenali beberapa tipe konten berikut:

  Jenis    MIME type           Ekstensi
  -------- ------------------- ----------
  Video    `video/mp4`         `.mp4`
  Video    `video/webm`        `.webm`
  Video    `video/quicktime`   `.mov`
  Gambar   `image/jpeg`        `.jpg`
  Gambar   `image/png`         `.png`
  Gambar   `image/webp`        `.webp`
  Gambar   `image/gif`         `.gif`
  Gambar   `image/avif`        `.avif`
  Gambar   `image/heic`        `.heic`
  Audio    `audio/mpeg`        `.mp3`
  Audio    `audio/mp4`         `.m4a`

Daftar ini adalah tipe yang ditangani oleh route download, bukan jaminan
bahwa setiap platform selalu menyediakan semua format tersebut.

### Format keluaran hasil pemrosesan

-   **MP3:** `audio/mpeg`
-   **Slideshow:** `video/mp4`
-   **Metadata API:** `application/json`
-   **File unduhan:** mengikuti MIME type media sumber yang berhasil
    diambil.

### Format file proyek

-   `.tsx`: komponen React dan halaman Next.js dengan TypeScript.
-   `.ts`: modul TypeScript, API route, hooks, dan logika aplikasi.
-   `.css`: stylesheet.
-   `.json`: konfigurasi package, TypeScript, dan deployment.
-   `.md`: dokumentasi Markdown.
-   `.png` atau aset gambar lain: aset statis di `public/` jika
    digunakan.

## API Internal

Endpoint yang terlihat pada source code:

  ------------------------------------------------------------------------
  Endpoint                 Metode                  Fungsi
  ------------------------ ----------------------- -----------------------
  `/api/resolve?url=...`   GET                     Validasi dan memproses
                                                   URL, lalu meminta data
                                                   ke provider

  `/api/details?url=...`   GET                     Mengambil metadata
                                                   tambahan

  `/api/download?...`      GET                     Mengambil dan
                                                   menyajikan file media

  `/api/mp3?...`           GET                     Membuat keluaran audio
                                                   MP3

  `/api/slideshow?...`     GET                     Membuat video slideshow
                                                   dari sumber yang
                                                   didukung
  ------------------------------------------------------------------------

Semua endpoint pemrosesan media didefinisikan menggunakan Node.js
runtime dan respons tertentu menggunakan `Cache-Control: no-store`.
Endpoint download dan pemrosesan media menggunakan parameter bertanda
tangan serta masa berlaku untuk mengurangi risiko manipulasi URL.

### Ringkasan alur resolve

1.  Frontend mengirim URL ke `/api/resolve`.
2.  Server memeriksa apakah URL dapat dikenali.
3.  Registry memilih provider berdasarkan ID platform.
4.  Provider mengambil data dari sumber yang sesuai.
5.  Data dikembalikan dalam bentuk `ResolveResponse`.
6.  Frontend menampilkan hasil melalui kartu hasil.

## Konfigurasi Lingkungan

Repository menyediakan `env.example` dengan variabel berikut:

  -----------------------------------------------------------------------
  Variabel                            Kegunaan
  ----------------------------------- -----------------------------------
  `ORBIT_MOCK`                        Mengaktifkan provider mock untuk
                                      pengujian

  `RAPIDAPI_KEY`                      Kredensial layanan RapidAPI yang
                                      digunakan integrasi terkait

  `SIGNING_SECRET`                    Secret untuk
                                      penandatanganan/verifikasi URL

  `TELEGRAM_BOT_TOKEN`                Token bot Telegram untuk integrasi
                                      terkait

  `TELEGRAM_WEBHOOK_SECRET`           Secret validasi webhook Telegram

  `TELEGRAM_ALLOWED_IDS`              Daftar ID Telegram yang diizinkan

  `TELEGRAM_BASE_URL`                 URL dasar layanan/API Telegram yang
                                      dikonfigurasi

  `TELEGRAM_YT_QUALITY`               Preferensi kualitas YouTube untuk
                                      integrasi Telegram; contoh `480p`
  -----------------------------------------------------------------------

Buat file `.env.local` berdasarkan `env.example`, lalu isi nilai yang
diperlukan sesuai integrasi yang benar-benar diaktifkan. Jangan
memasukkan secret ke source code, commit Git, atau frontend/browser.

`ORBIT_MOCK=1` mengarahkan registry ke provider mock. Mode ini berguna
untuk pengujian alur UI tanpa mengandalkan provider nyata.

## Menjalankan Secara Lokal

Persyaratan umum:

-   Node.js yang kompatibel dengan Next.js 15;
-   npm;
-   variabel lingkungan yang diperlukan oleh provider dan fitur
    pemrosesan.

Contoh langkah:

``` bash
git clone https://github.com/zero-route/Orbit-Media-Downloader.git
cd Orbit-Media-Downloader

npm install

# Buat .env.local berdasarkan env.example
npm run dev
```

Buka `http://localhost:3000` di browser.

Untuk membuat build produksi:

``` bash
npm run build
npm run start
```

Script yang tersedia di `package.json` adalah `dev`, `build`, `start`,
dan `lint`.

## Deployment

Repository menyertakan `vercel.json` dan konfigurasi Next.js yang
mengarahkan deployment ke region Vercel `sin1` (Singapore).

`next.config.ts` juga mengatur `ffmpeg-static` sebagai server external
package dan menyertakan aset FFmpeg untuk route `/api/mp3` serta
`/api/slideshow` pada output tracing.

Sebelum deployment:

1.  Isi environment variables di dashboard hosting.
2.  Pastikan `SIGNING_SECRET` kuat dan tidak berubah sembarangan.
3.  Pastikan provider eksternal dan API key aktif.
4.  Uji endpoint download, MP3, dan slideshow di lingkungan hosting.
5.  Perhatikan batas durasi eksekusi serverless dan ukuran file media.
6.  Pastikan kebijakan penggunaan provider dan platform sumber dipatuhi.

## Keamanan dan Privasi

Beberapa mekanisme yang terlihat pada implementasi:

-   URL input diperiksa dan dibatasi pada protokol HTTP/HTTPS.
-   URL media pada route download diperiksa melalui validasi host
    publik.
-   URL untuk operasi download, MP3, dan slideshow menggunakan signature
    dan expiry.
-   Respons tertentu menggunakan `Cache-Control: no-store`.
-   Pengambilan media memiliki penanganan error, retry terbatas, dan
    streaming.
-   Secret disediakan melalui environment variables, bukan sebagai
    konfigurasi frontend.

Hal yang tetap perlu dijaga:

-   Jangan pernah mengekspos `RAPIDAPI_KEY`, `SIGNING_SECRET`, atau
    token bot ke browser.
-   Batasi penggunaan endpoint agar tidak menjadi proxy terbuka atau
    disalahgunakan.
-   Pertimbangkan rate limiting, batas ukuran file, timeout, logging
    yang tidak membocorkan URL sensitif, dan pemantauan biaya provider.
-   Evaluasi kebijakan privasi provider eksternal. Penggunaan Orbit
    tidak berarti data sama sekali tidak melewati layanan pihak ketiga.
-   Jangan mengunduh atau menyebarkan konten tanpa hak atau izin yang
    sesuai.

## Batasan dan Hal yang Perlu Diperhatikan

-   Dukungan platform ditentukan oleh implementasi provider, bukan hanya
    deteksi domain.
-   Perubahan API, pembatasan akses, URL privat, konten yang dihapus,
    dan tautan kedaluwarsa dapat menyebabkan proses gagal.
-   Sebagian data detail mungkin tidak tersedia atau dimuat belakangan.
-   Hasil download mengikuti ketersediaan dan format yang diberikan
    sumber/provider.
-   Pemrosesan FFmpeg membutuhkan resource CPU, memori, waktu eksekusi,
    dan konfigurasi hosting yang memadai.
-   Deployment serverless dapat memiliki batas waktu dan ukuran respons;
    file besar atau proses lama perlu diuji.
-   Orbit bukan layanan arsip atau penyimpanan permanen.

## Pengembangan Selanjutnya

Arah pengembangan yang dapat dipertimbangkan:

-   menambah provider dengan struktur `MediaResult` yang sama;
-   menambah validasi dan pesan error yang lebih spesifik per platform;
-   menambahkan rate limiting dan proteksi penyalahgunaan API;
-   menambah batas ukuran file dan pengendalian proses FFmpeg;
-   meningkatkan aksesibilitas dan pengalaman mobile;
-   menambah pengujian otomatis untuk deteksi URL, provider, signature,
    dan endpoint;
-   mendokumentasikan secara eksplisit provider eksternal dan data yang
    diproses;
-   menambahkan pemantauan kesehatan provider agar kegagalan sumber
    lebih mudah diketahui.

## Lisensi dan Penggunaan yang Bertanggung Jawab

Gunakan Orbit untuk media yang memang boleh diakses dan disimpan oleh
pengguna. Hormati hak cipta, privasi orang lain, syarat layanan
platform, dan ketentuan provider/API yang digunakan.

Dokumentasi ini menjelaskan struktur dan perilaku yang terlihat pada
source code repository. Detail integrasi eksternal dapat berubah
mengikuti konfigurasi environment, provider, dan versi kode.

------------------------------------------------------------------------

**Repository:** https://github.com/zero-route/Orbit-Media-Downloader\
**Live application:** https://orbit-plum-alpha.vercel.app/

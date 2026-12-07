# Peta Luas Kabupaten Merauke + Login Admin (Firebase)

## Struktur file
- `index.html` – peta (hasil qgis2web) + 2 baris tambahan (admin.css, admin.js)
- `admin.js`, `admin.css` – fitur login admin & edit data
- `firebase-config.js` – config Firebase (WAJIB diisi)
- `firestore.rules` – aturan keamanan database (tempel di Firebase Console)

## Setup Firebase
1. https://console.firebase.google.com → **Add project**.
2. **Build > Authentication > Get started > Sign-in method** → aktifkan **Email/Password**.
3. **Authentication > Users > Add user** → buat akun admin (email + password). Salin **User UID**-nya.
4. **Build > Firestore Database > Create database** (mode production).
5. Tab **Rules** → tempel isi `firestore.rules`, ganti `GANTI_DENGAN_UID_ADMIN` dengan UID tadi → **Publish**.
6. **Project settings > General > Your apps > Web (</>)** → daftarkan app, salin `firebaseConfig` ke `firebase-config.js`.
7. **Authentication > Settings > Authorized domains** → tambahkan `USERNAME.github.io` (dan domain custom bila ada).
8. (Disarankan) **Authentication > Settings > User actions** → nonaktifkan "Enable create (sign-up)".

## Deploy ke GitHub Pages
Upload semua file ke repo → Settings > Pages → Deploy from branch (`main`, folder `/root`).
Tes lokal harus lewat server (mis. `python -m http.server`), bukan buka file langsung, karena memakai ES module.

## Cara pakai
- Pengunjung: klik distrik → lihat popup (luas, penduduk, kepadatan, keterangan).
- Admin: klik "Login Admin" (kiri bawah) → klik distrik → "Edit data" → Simpan.
- Data tersimpan di Firestore koleksi `distrik`, dokumen `{fid}`; tampil realtime ke semua pengunjung.
- Mau field tambahan? Tambah di array `FIELDS` di `admin.js`.

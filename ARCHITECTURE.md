# Arsitektur Sistem — SIPESAN (Sistem Informasi Perizinan Santri Pesantren)

## 1. Gambaran Arsitektur
- **Frontend**: React 19 + TypeScript + Vite + Tailwind CSS v4 (desain modern minimalist pesantren, palette Navy `#243B64`, Cream `#F5F0E6`, White `#FFFFFF`, Muted Gold `#C6A66B`, Charcoal `#30343B`, tanpa warna hijau).
- **Backend / Database**: Firebase Cloud Firestore (`ai-studio-8a20f06e-ff1b-4c99-a789-7263930939bc`) + Firebase Authentication (Email & Password murni, tanpa Google Login) + Firebase Storage untuk lampiran dokumen izin.
- **Keamanan**: RBAC berbasis koleksi `/roles/{uid}` yang dikunci `firestore.rules` menggunakan Eight Pillars of Hardened Rules (Validasi skema, validasi ID, larangan shadow field, `affectedKeys().hasOnly()`, status terminal, `request.time`, isolasi PII, dan filter `allow list`).

## 2. Diagram Relasi Data (ERD)
- `dormitories (1) ── (N) rooms (1) ── (N) students`
- `users (1) ── (1) roles`
- `parents (1) ── (N) parent_student_relations (N) ── (1) students`
- `employees (pengurus/mudir/gerbang) ── (N) students (via assignedMusyrifUid)`
- `leave_categories (1) ── (N) leave_requests`
- `students (1) ── (N) leave_requests`
- `leave_requests (1) ── (N) leave_approvals`
- `leave_requests (1) ── (N) leave_status_histories`
- `leave_requests (1) ── (N) leave_extensions`
- `leave_requests (1) ── (1) qr_tokens`
- `leave_requests (1) ── (0..1) departure_records`
- `leave_requests (1) ── (0..1) return_records`

## 3. Alur Autentikasi Email & Password
1. Pengguna login melalui satu halaman `/login` menggunakan Email & Password (tidak ada Google Login, tidak ada pilihan role manual).
2. Firebase Auth memvalidasi kredensial dan mengembalikan `user`.
3. Aplikasi membaca dokumen `/users/{uid}` dan `/roles/{uid}`.
4. Jika `isActive == false`, sesi langsung ditolak & dikeluarkan.
5. Jika `email_verified == false`, sistem menampilkan layar verifikasi email (kecuali saat melihat status profil sendiri).
6. Sistem mengarahkan pengguna otomatis ke dashboard sesuai role:
   - `super_admin` -> Dashboard Utama & Pengaturan
   - `kepala_asrama` -> Dashboard Mudir & Persetujuan Akhir
   - `pengurus` -> Dashboard Santri Binaan & Pemeriksaan
   - `petugas_gerbang` -> Dashboard Gerbang & Scanner QR
   - `santri` -> Portal Santri (Pengajuan & QR Surat Izin)
   - `orang_tua` -> Portal Orang Tua (Konfirmasi Anak & Riwayat)

## 4. Alur Persetujuan Berlapis
`Draft` -> `Menunggu Pemeriksaan Pengurus` -> *(bila wajib)* `Menunggu Konfirmasi Orang Tua` -> *(bila wajib)* `Menunggu Persetujuan Kepala Asrama` -> `Disetujui` *(otomatis terbit Surat Izin Digital + Token QR acak non-PII)*.
Penolakan di tahap mana pun wajib menyertakan alasan (`ditolak`). Revisi mengembalikan ke status `perlu_revisi`.

## 5. Alur Verifikasi QR, Check-Out & Check-In
1. Setelah `status == 'disetujui'`, sistem menerbitkan `qr_tokens/{randomToken}` (token acak 32 karakter, tanpa data PII).
2. Petugas gerbang memindai QR via kamera (`html5-qrcode`) atau mencari nomor izin manual.
3. **Check-Out** (Firestore Transaction): cek `status == 'disetujui'`, `gateStatus == 'belum_keluar'`, `usedForCheckout == false`. Catat `departure_records`, ubah `gateStatus -> 'sedang_keluar'`, tandai `usedForCheckout = true`, catat `gate_verification_logs`.
4. **Check-In** (Firestore Transaction): cek `gateStatus in ['sedang_keluar', 'terlambat_kembali', 'perlu_tindak_lanjut']`, `usedForCheckin == false`. Hitung keterlambatan berdasarkan zona waktu `Asia/Jakarta`, catat `return_records`, ubah `gateStatus -> 'sudah_kembali'`, tandai `usedForCheckin = true`, catat `gate_verification_logs`.

## 6. Matriks Hak Akses (Role Permission Matrix)
| Fitur | Super Admin | Kepala Asrama | Pengurus | Petugas Gerbang | Santri | Orang Tua |
|---|---|---|---|---|---|---|
| Kelola Akun, Asrama, Kamar, Kategori | Ya | Lihat | Tidak | Tidak | Tidak | Tidak |
| Kelola Data Santri | Ya | Lihat | Binaan | Lihat Terbatas | Profil Sendiri | Anak Terhubung |
| Ajukan Izin | Ya | Tidak | Bantu Ajukan | Tidak | Sendiri | Anak Terhubung |
| Pemeriksaan Pengurus | Ya | Ya | Binaan | Tidak | Tidak | Tidak |
| Konfirmasi Orang Tua | Override | Tidak | Tidak | Tidak | Tidak | Anak Terhubung |
| Persetujuan Akhir Mudir | Ya | Ya | Tidak | Tidak | Tidak | Tidak |
| Scan QR, Check-Out & Check-In | Ya | Lihat | Lihat | Ya | Lihat QR | Lihat Status |
| Laporan & Export PDF/Excel | Semua | Semua | Binaan | Log Gerbang | Riwayat Sendiri | Riwayat Anak |

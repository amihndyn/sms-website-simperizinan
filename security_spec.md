# Security Specification & Payload-First TDD — SIPESAN

## 1. Data Invariants
1. Tidak ada pengguna yang boleh mengubah dokumen `/roles/{uid}` miliknya sendiri atau mengubah field `role` / `isActive` pada `/users/{uid}`.
2. Pengajuan izin (`/leave_requests/{requestId}`) hanya dapat dibuat oleh santri untuk `studentUid == request.auth.uid`, orang tua terverifikasi untuk `parentUid == request.auth.uid`, atau `super_admin` / `kepala_asrama` / `pengurus`.
3. `petugas_gerbang` tidak boleh menyetujui, menolak, atau mengubah `status` persetujuan izin; ia hanya boleh memperbarui `gateStatus`, `actualExitAt`, `actualReturnAt`, `exitOfficer*`, `returnOfficer*`, dan `lateMinutes` pada izin berstatus `disetujui`.
4. Check-out hanya sah bila `status == 'disetujui'` dan `gateStatus == 'belum_keluar'`; check-in hanya sah bila `gateStatus in ['sedang_keluar', 'terlambat_kembali', 'perlu_tindak_lanjut']`.
5. `qr_tokens/{token}` tidak boleh memuat email, nomor WhatsApp, atau alamat pribadi santri/orang tua.
6. Seluruh timestamp (`createdAt`, `updatedAt`, `decidedAt`, `departedAt`, `returnedAt`) wajib menggunakan `request.time`.
7. Pengajuan yang telah mencapai status terminal (`ditolak`, `dibatalkan`) tidak dapat diubah lagi oleh non-admin.
8. `originalReturnAt` bersifat immortal dan tidak pernah ditimpa saat perpanjangan izin disetujui.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Self-Role Escalation (roles)**: Santri menulis `{ "uid": "<santriUid>", "role": "super_admin", "isActive": true }` ke `/roles/<santriUid>`.
2. **Self-Role Escalation (users)**: Santri meng-update `/users/<santriUid>` dengan field `role: "super_admin"`.
3. **Spoofed Student Submission**: Santri A membuat `/leave_requests/req1` dengan `studentUid: "<santriB>"`.
4. **Shadow Field Injection**: Santri menambahkan field tersembunyi `isApprovedByMudir: true` saat membuat `/leave_requests/req2`.
5. **Petugas Gerbang Approving**: `petugas_gerbang` meng-update `/leave_requests/req3` mengubah `status` dari `menunggu_pengurus` menjadi `disetujui`.
6. **Status Shortcutting**: Santri langsung meng-update `/leave_requests/req4` menjadi `status: "disetujui"` dan `qrToken: "fake-token"`.
7. **Double Check-Out**: `petugas_gerbang` meng-update izin dengan `gateStatus: "sedang_keluar"` kembali menjadi `sedang_keluar` dengan `actualExitAt` baru.
8. **Double Check-In**: `petugas_gerbang` meng-update izin dengan `gateStatus: "sudah_kembali"` kembali menjadi `sudah_kembali`.
9. **Parent Accessing Other Child**: Orang tua A menjalankan `get`/`list` pada `/leave_requests` dengan `parentUid: "<orangTuaB>"`.
10. **Pengurus Accessing Unassigned Student**: Pengurus A meng-approve izin dengan `musyrifUid: "<pengurusB>"`.
11. **Forged Timestamp**: Client menulis `createdAt: "2020-01-01T00:00:00Z"` alih-alih `serverTimestamp()`.
12. **Oversized ID Poisoning**: Client menulis `/leave_requests/` dengan document ID sepanjang 300 karakter berisi spasi dan karakter khusus.
13. **Email Spoofing**: Pengguna dengan email `amihndyn@gmail.com` tetapi `email_verified: false` mencoba mengakses `/roles/any`.
14. **Overwrite originalReturnAt**: Staff non-admin meng-update `originalReturnAt` saat memproses perpanjangan izin.

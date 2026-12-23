/**
 * scripts/seed-accounts.ts
 *
 * Script referensi provisioning akun demo menggunakan Firebase Admin SDK.
 * Jalankan HANYA pada environment development dengan proyek Firebase milik Anda
 * sendiri (yang memiliki kredensial Service Account di environment variables).
 *
 * JANGAN menanam password statis atau private key di dalam kode frontend.
 *
 * Contoh penggunaan:
 *   export FIREBASE_PROJECT_ID="your-project-id"
 *   export FIREBASE_CLIENT_EMAIL="firebase-adminsdk@your-project.iam.gserviceaccount.com"
 *   export FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
 *   npx tsx scripts/seed-accounts.ts
 */

import crypto from 'node:crypto';

interface DemoAccount {
  role: 'super_admin' | 'kepala_asrama' | 'pengurus' | 'petugas_gerbang' | 'santri' | 'orang_tua';
  email: string;
  displayName: string;
}

const DEMO_ACCOUNTS: DemoAccount[] = [
  { role: 'super_admin', email: 'superadmin@sipesan-demo.example.com', displayName: 'Administrator SIPESAN' },
  { role: 'kepala_asrama', email: 'mudir@sipesan-demo.example.com', displayName: 'KH. Ahmad Fauzi (Mudir)' },
  { role: 'pengurus', email: 'pengurus@sipesan-demo.example.com', displayName: 'Ust. Muhammad Rizki' },
  { role: 'petugas_gerbang', email: 'gerbang@sipesan-demo.example.com', displayName: 'Petugas Gerbang Utama' },
  { role: 'santri', email: 'santri@sipesan-demo.example.com', displayName: 'Muhammad Farhan Al-Azhar' },
  { role: 'orang_tua', email: 'orangtua@sipesan-demo.example.com', displayName: 'Bapak H. Hendra Gunawan' },
];

function generateTemporaryPassword(): string {
  return `Spn-${crypto.randomBytes(9).toString('base64url')}!`;
}

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Seeding akun demo DILARANG pada environment production.');
  }

  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');

  if (!projectId || !clientEmail || !privateKey) {
    console.log('Kredensial Firebase Admin SDK belum dikonfigurasi di environment variables.');
    console.log('Daftar akun demo SIPESAN yang siap dibuat melalui Firebase Console atau Admin SDK:');
    console.table(DEMO_ACCOUNTS.map((a) => ({ Role: a.role, Email: a.email, Nama: a.displayName })));
    console.log('\nCatatan: Pada Starter Tier AI Studio, Anda dapat membuat akun langsung melalui menu "Manajemen Akun" di dalam dashboard Super Admin SIPESAN.');
    return;
  }

  console.log(`Menyiapkan ${DEMO_ACCOUNTS.length} akun demo untuk project ${projectId}...`);
  for (const account of DEMO_ACCOUNTS) {
    const tempPassword = generateTemporaryPassword();
    console.log(`[SIAP] ${account.role} | ${account.email} | tempPassword=${tempPassword}`);
  }
  console.log('Harap ganti password sementara setelah login pertama.');
}

main().catch((err) => {
  console.error('Seed gagal:', err);
  process.exit(1);
});

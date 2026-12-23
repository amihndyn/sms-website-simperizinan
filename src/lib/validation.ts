import { z } from 'zod';

/**
 * Zod validation schemas synchronized strictly with firebase-blueprint.json maxLength/minLength constraints.
 */
export const loginSchema = z.object({
  email: z.string().trim().email('Alamat email tidak valid').max(160),
  password: z.string().min(6, 'Password minimal 6 karakter').max(128),
});

export const dormitorySchema = z.object({
  code: z.string().trim().min(1, 'Kode asrama wajib diisi').max(24, 'Kode asrama maksimal 24 karakter'),
  name: z.string().trim().min(1, 'Nama asrama wajib diisi').max(100, 'Nama asrama maksimal 100 karakter'),
  gender: z.enum(['putra', 'putri']),
  headName: z.string().trim().max(120).optional().default(''),
  capacity: z.coerce.number().min(0).max(5000).default(0),
  status: z.enum(['aktif', 'nonaktif']).default('aktif'),
});

export const roomSchema = z.object({
  dormitoryId: z.string().trim().min(1, 'Asrama wajib dipilih').max(128),
  buildingName: z.string().trim().max(100).optional().default(''),
  roomNumber: z.string().trim().min(1, 'Nomor kamar wajib diisi').max(32, 'Nomor kamar maksimal 32 karakter'),
  capacity: z.coerce.number().min(1, 'Kapasitas minimal 1').max(500),
  musyrifUid: z.string().trim().max(128).optional().default(''),
  musyrifName: z.string().trim().max(120).optional().default(''),
});

export const studentSchema = z.object({
  nis: z.string().trim().min(1, 'NIS wajib diisi').max(40, 'NIS maksimal 40 karakter'),
  fullName: z.string().trim().min(1, 'Nama santri wajib diisi').max(120, 'Nama santri maksimal 120 karakter'),
  gender: z.enum(['putra', 'putri']),
  gradeLevel: z.string().trim().min(1, 'Kelas / jenjang wajib diisi').max(60, 'Kelas maksimal 60 karakter'),
  entryYear: z.string().trim().max(10, 'Tahun masuk maksimal 10 karakter').optional().default(''),
  dormitoryId: z.string().trim().min(1, 'Asrama wajib dipilih').max(128),
  roomId: z.string().trim().min(1, 'Kamar wajib dipilih').max(128),
  parentName: z.string().trim().max(120).optional().default(''),
  parentWhatsapp: z.string().trim().max(32).optional().default(''),
  parentUid: z.string().trim().max(128).optional().default(''),
  userUid: z.string().trim().max(128).optional().default(''),
  assignedMusyrifUid: z.string().trim().max(128).optional().default(''),
  assignedMusyrifName: z.string().trim().max(120).optional().default(''),
  status: z.enum(['aktif', 'di_luar', 'arsip']).default('aktif'),
});

export const leaveCategorySchema = z.object({
  code: z.string().trim().min(2).max(32),
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(300).optional().default(''),
  maxDurationHours: z.coerce.number().min(1).max(2160),
  requiresDocument: z.boolean().default(false),
  requiresParentApproval: z.boolean().default(true),
  requiresMudirApproval: z.boolean().default(true),
  requiresEscort: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

export const leaveRequestFormSchema = z
  .object({
    studentId: z.string().trim().min(1, 'Identitas santri wajib tersedia').max(128),
    categoryId: z.string().trim().min(1, 'Kategori izin wajib dipilih').max(128),
    reason: z.string().trim().min(4, 'Alasan izin minimal 4 karakter').max(500),
    destination: z.string().trim().min(2, 'Tujuan izin wajib diisi').max(160),
    destinationAddress: z.string().trim().max(300).optional().default(''),
    medicalComplaint: z.string().trim().max(300).optional().default(''),
    healthFacility: z.string().trim().max(160).optional().default(''),
    exitDate: z.string().min(1, 'Tanggal keluar wajib diisi'),
    exitTime: z.string().min(1, 'Jam keluar wajib diisi'),
    returnDate: z.string().min(1, 'Tanggal kembali wajib diisi'),
    returnTime: z.string().min(1, 'Jam kembali wajib diisi'),
    escortName: z.string().trim().max(120).optional().default(''),
    escortRelation: z.string().trim().max(60).optional().default(''),
    escortPhone: z.string().trim().max(32).optional().default(''),
    notes: z.string().trim().max(500).optional().default(''),
  })
  .refine(
    (v) => {
      const start = new Date(`${v.exitDate}T${v.exitTime}:00+07:00`);
      const end = new Date(`${v.returnDate}T${v.returnTime}:00+07:00`);
      return !Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime()) && end > start;
    },
    {
      message: 'Waktu kembali harus lebih akhir daripada waktu keluar.',
      path: ['returnDate'],
    },
  );

export const extensionSchema = z.object({
  returnDate: z.string().min(1, 'Tanggal kembali baru wajib diisi'),
  returnTime: z.string().min(1, 'Jam kembali baru wajib diisi'),
  reason: z.string().trim().min(4, 'Alasan perpanjangan minimal 4 karakter').max(400),
});

export const createUserAccountSchema = z.object({
  displayName: z.string().trim().min(2, 'Nama lengkap wajib diisi').max(120),
  email: z.string().trim().email('Email tidak valid').max(160),
  password: z.string().min(8, 'Password sementara minimal 8 karakter').max(128),
  role: z.enum(['super_admin', 'kepala_asrama', 'pengurus', 'petugas_gerbang', 'santri', 'orang_tua']),
  phone: z.string().trim().max(32).optional().default(''),
  position: z.string().trim().max(80).optional().default(''),
  nip: z.string().trim().max(40).optional().default(''),
  dormitoryName: z.string().trim().max(120).optional().default(''),
  address: z.string().trim().max(300).optional().default(''),
});

export const systemSettingSchema = z.object({
  pesantrenName: z.string().trim().min(2, 'Nama pesantren wajib diisi').max(160),
  pesantrenAddress: z.string().trim().max(300).optional().default(''),
  pesantrenPhone: z.string().trim().max(40).optional().default(''),
  timezone: z.string().trim().min(3).max(60).default('Asia/Jakarta'),
  defaultParentApproval: z.boolean().default(true),
  whatsappEnabled: z.boolean().default(false),
});

import type { Timestamp } from 'firebase/firestore';

export type UserRole =
  | 'super_admin'
  | 'kepala_asrama'
  | 'pengurus'
  | 'petugas_gerbang'
  | 'santri'
  | 'orang_tua';

export type LeaveStatus =
  | 'draft'
  | 'menunggu_pengurus'
  | 'menunggu_orang_tua'
  | 'menunggu_kepala_asrama'
  | 'disetujui'
  | 'ditolak'
  | 'perlu_revisi'
  | 'dibatalkan';

export type GateStatus =
  | 'belum_keluar'
  | 'sedang_keluar'
  | 'sudah_kembali'
  | 'terlambat_kembali'
  | 'perlu_tindak_lanjut';

export type FirestoreTime = Timestamp | Date | string | number | null | undefined;

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  mustChangePassword?: boolean;
  phone?: string;
  studentId?: string;
  parentId?: string;
  employeeId?: string;
  createdAt?: FirestoreTime;
  updatedAt?: FirestoreTime;
}

export interface RoleGrant {
  uid: string;
  role: UserRole;
  isActive: boolean;
  studentId?: string;
  parentId?: string;
  updatedAt?: FirestoreTime;
}

export interface Dormitory {
  id: string;
  code: string;
  name: string;
  gender: 'putra' | 'putri';
  headUid?: string;
  headName?: string;
  capacity?: number;
  status: 'aktif' | 'nonaktif';
  createdAt?: FirestoreTime;
  updatedAt?: FirestoreTime;
}

export interface Room {
  id: string;
  dormitoryId: string;
  dormitoryName: string;
  buildingName?: string;
  roomNumber: string;
  capacity: number;
  musyrifUid?: string;
  musyrifName?: string;
  createdAt?: FirestoreTime;
  updatedAt?: FirestoreTime;
}

export interface Student {
  id: string;
  nis: string;
  fullName: string;
  gender: 'putra' | 'putri';
  gradeLevel: string;
  entryYear?: string;
  dormitoryId: string;
  dormitoryName: string;
  roomId: string;
  roomName: string;
  parentName?: string;
  parentWhatsapp?: string;
  parentUid?: string;
  userUid?: string;
  assignedMusyrifUid?: string;
  assignedMusyrifName?: string;
  status: 'aktif' | 'di_luar' | 'arsip';
  createdAt?: FirestoreTime;
  updatedAt?: FirestoreTime;
}

export interface ParentRecord {
  id: string;
  fullName: string;
  whatsapp: string;
  email: string;
  address?: string;
  userUid?: string;
  isVerified: boolean;
  createdAt?: FirestoreTime;
  updatedAt?: FirestoreTime;
}

export interface Employee {
  id: string;
  nip?: string;
  fullName: string;
  position: string;
  role: 'super_admin' | 'kepala_asrama' | 'pengurus' | 'petugas_gerbang';
  whatsapp?: string;
  email: string;
  userUid?: string;
  dormitoryName?: string;
  status: 'aktif' | 'nonaktif';
  createdAt?: FirestoreTime;
  updatedAt?: FirestoreTime;
}

export interface ParentStudentRelation {
  id: string;
  parentUid: string;
  parentName?: string;
  studentId: string;
  studentName?: string;
  relationship: string;
  isVerified: boolean;
  createdAt?: FirestoreTime;
}

export interface LeaveCategory {
  id: string;
  code: string;
  name: string;
  description?: string;
  maxDurationHours: number;
  requiresDocument: boolean;
  requiresParentApproval: boolean;
  requiresMudirApproval: boolean;
  requiresEscort: boolean;
  isActive: boolean;
  createdAt?: FirestoreTime;
  updatedAt?: FirestoreTime;
}

export interface LeaveRequest {
  id: string;
  permissionNumber: string;
  studentId: string;
  studentUid: string;
  studentName: string;
  studentNis: string;
  studentGrade?: string;
  dormitoryId: string;
  dormitoryName: string;
  roomId?: string;
  roomName?: string;
  musyrifUid?: string;
  musyrifName?: string;
  parentUid?: string;
  parentName?: string;
  categoryId: string;
  categoryCode?: string;
  categoryName: string;
  reason: string;
  destination: string;
  destinationAddress?: string;
  medicalComplaint?: string;
  healthFacility?: string;
  plannedExitAt: string;
  plannedReturnAt: string;
  originalReturnAt: string;
  escortName?: string;
  escortRelation?: string;
  escortPhone?: string;
  notes?: string;
  attachmentName?: string;
  attachmentUrl?: string;
  requiresParentApproval?: boolean;
  requiresMudirApproval?: boolean;
  status: LeaveStatus;
  gateStatus: GateStatus;
  rejectionReason?: string;
  qrToken?: string;
  actualExitAt?: string;
  actualReturnAt?: string;
  exitOfficerUid?: string;
  exitOfficerName?: string;
  returnOfficerUid?: string;
  returnOfficerName?: string;
  lateMinutes?: number;
  createdByUid: string;
  createdAt?: FirestoreTime;
  updatedAt?: FirestoreTime;
}

export interface LeaveApproval {
  id: string;
  requestId: string;
  permissionNumber?: string;
  studentUid?: string;
  parentUid?: string;
  musyrifUid?: string;
  stage: 'pengurus' | 'orang_tua' | 'kepala_asrama' | 'super_admin';
  approverUid: string;
  approverName: string;
  approverRole: string;
  decision: 'setuju' | 'tolak' | 'revisi';
  notes?: string;
  decidedAt?: FirestoreTime;
}

export interface LeaveStatusHistory {
  id: string;
  requestId: string;
  permissionNumber?: string;
  studentUid?: string;
  parentUid?: string;
  musyrifUid?: string;
  fromStatus?: string;
  toStatus: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  note?: string;
  createdAt?: FirestoreTime;
}

export interface LeaveExtension {
  id: string;
  requestId: string;
  permissionNumber: string;
  studentId: string;
  studentUid?: string;
  studentName: string;
  parentUid?: string;
  musyrifUid?: string;
  previousReturnAt: string;
  requestedReturnAt: string;
  reason: string;
  requestedByUid: string;
  requestedByName?: string;
  status: 'menunggu' | 'disetujui' | 'ditolak';
  reviewedByUid?: string;
  reviewedByName?: string;
  reviewNote?: string;
  createdAt?: FirestoreTime;
  updatedAt?: FirestoreTime;
}

export interface QrToken {
  token: string;
  requestId: string;
  permissionNumber: string;
  studentName: string;
  studentNis?: string;
  dormitoryName: string;
  roomName?: string;
  categoryName: string;
  destination: string;
  escortName?: string;
  plannedExitAt: string;
  plannedReturnAt: string;
  status: string;
  gateStatus: string;
  usedForCheckout: boolean;
  usedForCheckin: boolean;
  createdAt?: FirestoreTime;
  updatedAt?: FirestoreTime;
}

export interface DepartureRecord {
  id: string;
  requestId: string;
  permissionNumber: string;
  studentId: string;
  studentName: string;
  dormitoryName?: string;
  escortName?: string;
  officerUid: string;
  officerName: string;
  verifiedIdentity: boolean;
  verifiedEscort?: boolean;
  note?: string;
  departedAt?: FirestoreTime;
}

export interface ReturnRecord {
  id: string;
  requestId: string;
  permissionNumber: string;
  studentId: string;
  studentName: string;
  dormitoryName?: string;
  officerUid: string;
  officerName: string;
  plannedReturnAt: string;
  returnedAt?: FirestoreTime;
  lateMinutes: number;
  note?: string;
}

export interface GateVerificationLog {
  id: string;
  token: string;
  permissionNumber?: string;
  action: 'verify' | 'checkout' | 'checkin';
  result: 'berhasil' | 'ditolak';
  reason?: string;
  officerUid: string;
  officerName: string;
  createdAt?: FirestoreTime;
}

export interface AppNotification {
  id: string;
  recipientUid: string;
  title: string;
  message: string;
  type: string;
  requestId?: string;
  permissionNumber?: string;
  isRead: boolean;
  createdAt?: FirestoreTime;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  createdAt?: FirestoreTime;
}

export interface SystemSetting {
  id: string;
  pesantrenName: string;
  pesantrenAddress?: string;
  pesantrenPhone?: string;
  timezone: string;
  defaultParentApproval: boolean;
  whatsappEnabled: boolean;
  updatedByUid?: string;
  updatedAt?: FirestoreTime;
}

export type NavKey =
  | 'dashboard'
  | 'ajukan_izin'
  | 'perizinan'
  | 'gerbang'
  | 'monitoring'
  | 'master_data'
  | 'laporan'
  | 'notifikasi'
  | 'pengaturan'
  | 'verifikasi_qr';

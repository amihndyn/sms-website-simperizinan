import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
  orderBy,
  serverTimestamp,
  runTransaction,
  writeBatch,
  type QueryConstraint,
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { auth, db, storage, createSecondaryAuthUser, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  AppNotification,
  AuditLog,
  DepartureRecord,
  Dormitory,
  Employee,
  GateVerificationLog,
  LeaveApproval,
  LeaveCategory,
  LeaveExtension,
  LeaveRequest,
  LeaveStatus,
  LeaveStatusHistory,
  ParentRecord,
  ParentStudentRelation,
  QrToken,
  ReturnRecord,
  Room,
  Student,
  SystemSetting,
  UserProfile,
  UserRole,
} from '../lib/types';
import { computeMinutesLate, generateId, generatePermissionNumber, generateQrToken } from '../lib/utils';
import { dormitorySchema, leaveCategorySchema, roomSchema, studentSchema } from '../lib/validation';

export interface ActorInfo {
  uid: string;
  displayName: string;
  role: UserRole;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Audit & Notification Helpers
// ---------------------------------------------------------------------------
export async function logAudit(
  actor: ActorInfo,
  action: string,
  targetType: string,
  targetId: string,
  summary: string,
): Promise<void> {
  const id = generateId('aud');
  try {
    await setDoc(doc(db, 'audit_logs', id), {
      id,
      actorUid: actor.uid,
      actorName: actor.displayName.slice(0, 120),
      actorRole: actor.role,
      action: action.slice(0, 80),
      targetType: targetType.slice(0, 60),
      targetId: targetId.slice(0, 128),
      summary: summary.slice(0, 400),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Audit log write skipped:', err);
  }
}

export async function createNotification(payload: {
  recipientUid: string;
  title: string;
  message: string;
  type: string;
  requestId?: string;
  permissionNumber?: string;
}): Promise<void> {
  if (!payload.recipientUid || payload.recipientUid === 'unassigned') return;
  const id = generateId('ntf');
  try {
    await setDoc(
      doc(db, 'notifications', id),
      stripUndefined({
        id,
        recipientUid: payload.recipientUid,
        title: payload.title.slice(0, 140),
        message: payload.message.slice(0, 400),
        type: payload.type.slice(0, 40),
        requestId: payload.requestId,
        permissionNumber: payload.permissionNumber,
        isRead: false,
        createdAt: serverTimestamp(),
      }),
    );
  } catch (err) {
    console.warn('Notification write skipped:', err);
  }
}

export async function listNotificationsForUser(uid: string): Promise<AppNotification[]> {
  try {
    const q = query(
      collection(db, 'notifications'),
      where('recipientUid', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AppNotification);
  } catch {
    // Fallback without orderBy if composite index is still building
    try {
      const q = query(collection(db, 'notifications'), where('recipientUid', '==', uid), limit(50));
      const snap = await getDocs(q);
      return snap.docs.map((d) => d.data() as AppNotification);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'notifications');
    }
  }
}

export async function markNotificationRead(id: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', id), { isRead: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
  }
}

export async function markAllNotificationsRead(items: AppNotification[]): Promise<void> {
  const unread = items.filter((n) => !n.isRead);
  if (!unread.length) return;
  const batch = writeBatch(db);
  unread.forEach((n) => {
    batch.update(doc(db, 'notifications', n.id), { isRead: true });
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'notifications');
  }
}

// ---------------------------------------------------------------------------
// System Settings & Default Leave Categories Bootstrap (Admin Explicit Action)
// ---------------------------------------------------------------------------
export async function getSystemSettings(): Promise<SystemSetting | null> {
  try {
    const snap = await getDoc(doc(db, 'system_settings', 'global'));
    return snap.exists() ? (snap.data() as SystemSetting) : null;
  } catch {
    return null;
  }
}

export async function saveSystemSettings(
  actor: ActorInfo,
  data: Omit<SystemSetting, 'id' | 'updatedAt' | 'updatedByUid'>,
): Promise<void> {
  try {
    await setDoc(
      doc(db, 'system_settings', 'global'),
      stripUndefined({
        id: 'global',
        pesantrenName: data.pesantrenName,
        pesantrenAddress: data.pesantrenAddress || '',
        pesantrenPhone: data.pesantrenPhone || '',
        timezone: data.timezone || 'Asia/Jakarta',
        defaultParentApproval: Boolean(data.defaultParentApproval),
        whatsappEnabled: Boolean(data.whatsappEnabled),
        updatedByUid: actor.uid,
        updatedAt: serverTimestamp(),
      }),
    );
    await logAudit(actor, 'UPDATE_SETTINGS', 'system_settings', 'global', `Memperbarui pengaturan ${data.pesantrenName}`);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'system_settings/global');
  }
}

export async function initializeDefaultMasterConfig(actor: ActorInfo): Promise<void> {
  const defaults: Omit<LeaveCategory, 'createdAt' | 'updatedAt'>[] = [
    {
      id: 'cat_keluar_sementara',
      code: 'IZS',
      name: 'Izin Keluar Sementara',
      description: 'Keluar lingkungan pesantren dan kembali pada hari yang sama.',
      maxDurationHours: 8,
      requiresDocument: false,
      requiresParentApproval: false,
      requiresMudirApproval: false,
      requiresEscort: false,
      isActive: true,
    },
    {
      id: 'cat_izin_pulang',
      code: 'IZP',
      name: 'Izin Pulang',
      description: 'Pulang ke rumah untuk keperluan keluarga, akhir pekan, atau liburan.',
      maxDurationHours: 168,
      requiresDocument: false,
      requiresParentApproval: true,
      requiresMudirApproval: true,
      requiresEscort: true,
      isActive: true,
    },
    {
      id: 'cat_izin_berobat',
      code: 'IZB',
      name: 'Izin Berobat',
      description: 'Pemeriksaan atau pengobatan di fasilitas kesehatan luar pesantren.',
      maxDurationHours: 48,
      requiresDocument: true,
      requiresParentApproval: true,
      requiresMudirApproval: true,
      requiresEscort: true,
      isActive: true,
    },
    {
      id: 'cat_kegiatan_luar',
      code: 'IZK',
      name: 'Izin Kegiatan Luar',
      description: 'Lomba, kegiatan sekolah, organisasi, atau kunjungan edukasi resmi.',
      maxDurationHours: 96,
      requiresDocument: true,
      requiresParentApproval: false,
      requiresMudirApproval: true,
      requiresEscort: true,
      isActive: true,
    },
    {
      id: 'cat_izin_khusus',
      code: 'IZX',
      name: 'Izin Khusus',
      description: 'Keperluan mendesak atau kebijakan khusus pesantren.',
      maxDurationHours: 72,
      requiresDocument: true,
      requiresParentApproval: true,
      requiresMudirApproval: true,
      requiresEscort: true,
      isActive: true,
    },
  ];

  try {
    const batch = writeBatch(db);
    for (const c of defaults) {
      batch.set(doc(db, 'leave_categories', c.id), {
        ...c,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'system_settings', 'global'), {
      id: 'global',
      pesantrenName: 'Pondok Pesantren Modern Al-Amanah',
      pesantrenAddress: 'Jl. Raya Pesantren No. 12, Jawa Barat',
      pesantrenPhone: '021-8899-0011',
      timezone: 'Asia/Jakarta',
      defaultParentApproval: true,
      whatsappEnabled: false,
      updatedByUid: actor.uid,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    await logAudit(actor, 'INIT_DEFAULTS', 'leave_categories', 'batch', 'Menginisialisasi 5 kategori izin dan pengaturan awal.');
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'leave_categories');
  }
}

// ---------------------------------------------------------------------------
// Generic Scoped Readers
// ---------------------------------------------------------------------------
export async function listDormitories(): Promise<Dormitory[]> {
  try {
    const snap = await getDocs(query(collection(db, 'dormitories'), limit(100)));
    return snap.docs.map((d) => d.data() as Dormitory);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'dormitories');
  }
}

export async function saveDormitory(actor: ActorInfo, data: Omit<Dormitory, 'id' | 'createdAt' | 'updatedAt'>, existingId?: string): Promise<string> {
  const id = existingId || generateId('drm');
  const parsed = dormitorySchema.safeParse(data);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || 'Data asrama tidak valid.');
  }
  const clean = parsed.data;
  try {
    const payload = stripUndefined({
      id,
      code: clean.code.toUpperCase(),
      name: clean.name,
      gender: clean.gender,
      headUid: String(data.headUid || '').trim().slice(0, 128),
      headName: clean.headName,
      capacity: clean.capacity,
      status: clean.status,
      updatedAt: serverTimestamp(),
    });
    if (existingId) {
      await updateDoc(doc(db, 'dormitories', id), payload);
    } else {
      await setDoc(doc(db, 'dormitories', id), { ...payload, createdAt: serverTimestamp() });
    }
    await logAudit(actor, existingId ? 'UPDATE_DORMITORY' : 'CREATE_DORMITORY', 'dormitories', id, `${existingId ? 'Mengubah' : 'Menambah'} asrama ${data.name}`);
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `dormitories/${id}`);
  }
}

export async function deleteDormitory(actor: ActorInfo, id: string, name: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'dormitories', id));
    await logAudit(actor, 'DELETE_DORMITORY', 'dormitories', id, `Menghapus asrama ${name}`);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `dormitories/${id}`);
  }
}

export async function listRooms(): Promise<Room[]> {
  try {
    const snap = await getDocs(query(collection(db, 'rooms'), limit(200)));
    return snap.docs.map((d) => d.data() as Room);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'rooms');
  }
}

export async function saveRoom(actor: ActorInfo, data: Omit<Room, 'id' | 'createdAt' | 'updatedAt'>, existingId?: string): Promise<string> {
  const id = existingId || generateId('rm');
  const parsed = roomSchema.safeParse(data);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || 'Data kamar tidak valid.');
  }
  const clean = parsed.data;
  try {
    const payload = stripUndefined({
      id,
      dormitoryId: clean.dormitoryId,
      dormitoryName: String(data.dormitoryName || '').trim().slice(0, 100),
      buildingName: clean.buildingName,
      roomNumber: clean.roomNumber,
      capacity: clean.capacity,
      musyrifUid: clean.musyrifUid,
      musyrifName: clean.musyrifName,
      updatedAt: serverTimestamp(),
    });
    if (existingId) {
      await updateDoc(doc(db, 'rooms', id), payload);
    } else {
      await setDoc(doc(db, 'rooms', id), { ...payload, createdAt: serverTimestamp() });
    }
    await logAudit(actor, existingId ? 'UPDATE_ROOM' : 'CREATE_ROOM', 'rooms', id, `${existingId ? 'Mengubah' : 'Menambah'} kamar ${data.roomNumber} (${data.dormitoryName})`);
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `rooms/${id}`);
  }
}

export async function listLeaveCategories(): Promise<LeaveCategory[]> {
  try {
    const snap = await getDocs(query(collection(db, 'leave_categories'), limit(50)));
    return snap.docs.map((d) => d.data() as LeaveCategory);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'leave_categories');
  }
}

export async function saveLeaveCategory(
  actor: ActorInfo,
  data: Omit<LeaveCategory, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string,
): Promise<string> {
  const id = existingId || generateId('cat');
  const parsed = leaveCategorySchema.safeParse(data);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || 'Data kategori izin tidak valid.');
  }
  const clean = parsed.data;
  try {
    const payload = stripUndefined({
      id,
      code: clean.code.toUpperCase(),
      name: clean.name,
      description: clean.description,
      maxDurationHours: clean.maxDurationHours,
      requiresDocument: clean.requiresDocument,
      requiresParentApproval: clean.requiresParentApproval,
      requiresMudirApproval: clean.requiresMudirApproval,
      requiresEscort: clean.requiresEscort,
      isActive: clean.isActive,
      updatedAt: serverTimestamp(),
    });
    if (existingId) {
      await updateDoc(doc(db, 'leave_categories', id), payload);
    } else {
      await setDoc(doc(db, 'leave_categories', id), { ...payload, createdAt: serverTimestamp() });
    }
    await logAudit(actor, existingId ? 'UPDATE_CATEGORY' : 'CREATE_CATEGORY', 'leave_categories', id, `Menyimpan kategori izin ${data.name}`);
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `leave_categories/${id}`);
  }
}

// ---------------------------------------------------------------------------
// Students, Parents, Employees, Accounts
// ---------------------------------------------------------------------------
export async function listStudents(actor: ActorInfo): Promise<Student[]> {
  const constraints: QueryConstraint[] = [];
  if (actor.role === 'pengurus') {
    constraints.push(where('assignedMusyrifUid', '==', actor.uid));
  } else if (actor.role === 'santri') {
    constraints.push(where('userUid', '==', actor.uid));
  } else if (actor.role === 'orang_tua') {
    constraints.push(where('parentUid', '==', actor.uid));
  }
  constraints.push(limit(200));
  try {
    const snap = await getDocs(query(collection(db, 'students'), ...constraints));
    return snap.docs.map((d) => d.data() as Student);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'students');
  }
}

export async function saveStudent(
  actor: ActorInfo,
  data: Omit<Student, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string,
): Promise<string> {
  const id = existingId || generateId('str');
  const parsed = studentSchema.safeParse({
    ...data,
    nis: String(data.nis ?? '').trim(),
    fullName: String(data.fullName ?? '').trim(),
    gradeLevel: String(data.gradeLevel ?? '').trim(),
    entryYear: String(data.entryYear ?? '').trim(),
    dormitoryId: String(data.dormitoryId ?? '').trim(),
    roomId: String(data.roomId ?? '').trim(),
    parentName: String(data.parentName ?? '').trim(),
    parentWhatsapp: String(data.parentWhatsapp ?? '').trim(),
    parentUid: String(data.parentUid ?? '').trim(),
    userUid: String(data.userUid ?? '').trim(),
    assignedMusyrifUid: String(data.assignedMusyrifUid ?? '').trim(),
    assignedMusyrifName: String(data.assignedMusyrifName ?? '').trim(),
  });
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || 'Data santri tidak valid.');
  }
  const clean = parsed.data;
  const dormitoryName = String(data.dormitoryName ?? '').trim().slice(0, 100);
  const roomName = String(data.roomName ?? '').trim().slice(0, 60);
  if (!dormitoryName || !roomName) {
    throw new Error('Nama asrama dan nomor kamar wajib tersedia.');
  }
  try {
    const payload = stripUndefined({
      id,
      nis: clean.nis,
      fullName: clean.fullName,
      gender: clean.gender,
      gradeLevel: clean.gradeLevel,
      entryYear: clean.entryYear,
      dormitoryId: clean.dormitoryId,
      dormitoryName,
      roomId: clean.roomId,
      roomName,
      parentName: clean.parentName,
      parentWhatsapp: clean.parentWhatsapp,
      parentUid: clean.parentUid,
      userUid: clean.userUid,
      assignedMusyrifUid: clean.assignedMusyrifUid,
      assignedMusyrifName: clean.assignedMusyrifName,
      status: clean.status,
      updatedAt: serverTimestamp(),
    });
    if (existingId) {
      await updateDoc(doc(db, 'students', id), payload);
    } else {
      await setDoc(doc(db, 'students', id), { ...payload, createdAt: serverTimestamp() });
    }
    await logAudit(actor, existingId ? 'UPDATE_STUDENT' : 'CREATE_STUDENT', 'students', id, `${existingId ? 'Memperbarui' : 'Menambah'} santri ${clean.fullName} (${clean.nis})`);
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `students/${id}`);
  }
}

export async function archiveStudent(actor: ActorInfo, id: string, fullName: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'students', id), { status: 'arsip', updatedAt: serverTimestamp() });
    await logAudit(actor, 'ARCHIVE_STUDENT', 'students', id, `Mengarsipkan santri ${fullName}`);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `students/${id}`);
  }
}

export async function listUsers(actor: ActorInfo): Promise<UserProfile[]> {
  const constraints: QueryConstraint[] = [];
  if (actor.role === 'pengurus') {
    constraints.push(where('role', '==', 'santri'));
  }
  constraints.push(limit(200));
  try {
    const snap = await getDocs(query(collection(db, 'users'), ...constraints));
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function listEmployees(): Promise<Employee[]> {
  try {
    const snap = await getDocs(query(collection(db, 'employees'), limit(100)));
    return snap.docs.map((d) => d.data() as Employee);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'employees');
  }
}

export async function listParents(actor: ActorInfo): Promise<ParentRecord[]> {
  const constraints: QueryConstraint[] = [];
  if (actor.role === 'orang_tua') {
    constraints.push(where('userUid', '==', actor.uid));
  }
  constraints.push(limit(150));
  try {
    const snap = await getDocs(query(collection(db, 'parents'), ...constraints));
    return snap.docs.map((d) => d.data() as ParentRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'parents');
  }
}

export async function listParentStudentRelations(actor: ActorInfo): Promise<ParentStudentRelation[]> {
  const constraints: QueryConstraint[] = [];
  if (actor.role === 'orang_tua') {
    constraints.push(where('parentUid', '==', actor.uid));
  }
  constraints.push(limit(200));
  try {
    const snap = await getDocs(query(collection(db, 'parent_student_relations'), ...constraints));
    return snap.docs.map((d) => d.data() as ParentStudentRelation);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'parent_student_relations');
  }
}

export async function linkParentToStudent(
  actor: ActorInfo,
  parentUid: string,
  parentName: string,
  studentId: string,
  studentName: string,
  relationship: string,
): Promise<void> {
  const id = generateId('rel');
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'parent_student_relations', id), {
      id,
      parentUid,
      parentName,
      studentId,
      studentName,
      relationship,
      isVerified: true,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'students', studentId), {
      parentUid,
      parentName,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    await logAudit(actor, 'LINK_PARENT_STUDENT', 'parent_student_relations', id, `Menghubungkan ${parentName} ke santri ${studentName}`);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'parent_student_relations');
  }
}

/**
 * Provisions a real Firebase Auth account using an isolated secondary app instance
 * and writes user profile + RBAC role grant + corresponding employee/parent record.
 */
export async function provisionUserAccount(
  actor: ActorInfo,
  input: {
    displayName: string;
    email: string;
    password: string;
    role: UserRole;
    phone?: string;
    position?: string;
    nip?: string;
    dormitoryName?: string;
    address?: string;
  },
): Promise<string> {
  const { uid, email } = await createSecondaryAuthUser(input.email, input.password);
  try {
    const batch = writeBatch(db);
    let employeeId: string | undefined;
    let parentId: string | undefined;

    if (['super_admin', 'kepala_asrama', 'pengurus', 'petugas_gerbang'].includes(input.role)) {
      employeeId = generateId('emp');
      batch.set(
        doc(db, 'employees', employeeId),
        stripUndefined({
          id: employeeId,
          nip: input.nip || '',
          fullName: input.displayName,
          position: input.position || input.role.replace(/_/g, ' '),
          role: input.role,
          whatsapp: input.phone || '',
          email,
          userUid: uid,
          dormitoryName: input.dormitoryName || '',
          status: 'aktif',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    } else if (input.role === 'orang_tua') {
      parentId = generateId('prt');
      batch.set(
        doc(db, 'parents', parentId),
        stripUndefined({
          id: parentId,
          fullName: input.displayName,
          whatsapp: input.phone || '0800000000',
          email,
          address: input.address || '',
          userUid: uid,
          isVerified: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    }

    batch.set(
      doc(db, 'users', uid),
      stripUndefined({
        uid,
        displayName: input.displayName,
        email,
        role: input.role,
        isActive: true,
        mustChangePassword: true,
        phone: input.phone || '',
        employeeId,
        parentId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );

    batch.set(
      doc(db, 'roles', uid),
      stripUndefined({
        uid,
        role: input.role,
        isActive: true,
        parentId,
        updatedAt: serverTimestamp(),
      }),
    );

    await batch.commit();
    await logAudit(actor, 'CREATE_ACCOUNT', 'users', uid, `Membuat akun ${input.role}: ${email}`);
    return uid;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }
}

export async function toggleUserActive(actor: ActorInfo, targetUid: string, nextActive: boolean, role: UserRole): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', targetUid), { isActive: nextActive, updatedAt: serverTimestamp() });
    batch.set(
      doc(db, 'roles', targetUid),
      { uid: targetUid, role, isActive: nextActive, updatedAt: serverTimestamp() },
      { merge: true },
    );
    await batch.commit();
    await logAudit(actor, nextActive ? 'ACTIVATE_USER' : 'DEACTIVATE_USER', 'users', targetUid, `${nextActive ? 'Mengaktifkan' : 'Menonaktifkan'} akun ${targetUid}`);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
  }
}

// ---------------------------------------------------------------------------
// File Upload (Firebase Storage — Private Documents)
// ---------------------------------------------------------------------------
export async function uploadPermissionAttachment(studentId: string, file: File): Promise<{ name: string; url: string }> {
  const allowed = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
  if (!allowed.includes(file.type)) {
    throw new Error('Format file harus PDF, JPG, PNG, atau WEBP.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Ukuran dokumen maksimal 5 MB.');
  }
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
  const path = `permission_documents/${studentId}/${Date.now()}_${safeName}`;
  const storageRef = ref(storage, path);
  await uploadBytes(storageRef, file, { contentType: file.type });
  const url = await getDownloadURL(storageRef);
  return { name: safeName, url };
}

// ---------------------------------------------------------------------------
// Leave Requests & Multi-Stage Approval Workflow
// ---------------------------------------------------------------------------
export async function listLeaveRequests(actor: ActorInfo): Promise<LeaveRequest[]> {
  const constraints: QueryConstraint[] = [];
  if (actor.role === 'pengurus') {
    constraints.push(where('musyrifUid', '==', actor.uid));
  } else if (actor.role === 'santri') {
    constraints.push(where('studentUid', '==', actor.uid));
  } else if (actor.role === 'orang_tua') {
    constraints.push(where('parentUid', '==', actor.uid));
  }
  constraints.push(limit(200));

  try {
    const snap = await getDocs(query(collection(db, 'leave_requests'), ...constraints));
    const list = snap.docs.map((d) => d.data() as LeaveRequest);
    return list.sort((a, b) => {
      const ta = a.createdAt && typeof a.createdAt === 'object' && 'toMillis' in a.createdAt ? a.createdAt.toMillis() : 0;
      const tb = b.createdAt && typeof b.createdAt === 'object' && 'toMillis' in b.createdAt ? b.createdAt.toMillis() : 0;
      return tb - ta;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'leave_requests');
  }
}

export async function createLeaveRequest(
  actor: ActorInfo,
  student: Student,
  category: LeaveCategory,
  payload: {
    reason: string;
    destination: string;
    destinationAddress?: string;
    medicalComplaint?: string;
    healthFacility?: string;
    plannedExitAt: string;
    plannedReturnAt: string;
    escortName?: string;
    escortRelation?: string;
    escortPhone?: string;
    notes?: string;
    attachmentName?: string;
    attachmentUrl?: string;
    asDraft?: boolean;
  },
): Promise<{ id: string; permissionNumber: string }> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Sesi login tidak ditemukan. Silakan masuk kembali.');
  }
  const tokenRes = await currentUser.getIdTokenResult();
  if (!tokenRes.claims.email_verified) {
    await currentUser.getIdToken(true);
  }
  const callerUid = currentUser.uid;

  const id = generateId('req');
  const permissionNumber = generatePermissionNumber();
  const initialStatus: LeaveStatus = payload.asDraft ? 'draft' : 'menunggu_pengurus';

  const safeActorName = String(actor.displayName || currentUser.displayName || 'Pengguna SIPESAN').trim().slice(0, 120) || 'Pengguna SIPESAN';
  const safeStudentUid = String(student.userUid || callerUid).trim().slice(0, 128);
  const safeMusyrifUid = String(student.assignedMusyrifUid || (actor.role === 'pengurus' ? callerUid : '')).trim().slice(0, 128);
  const safeMusyrifName = String(student.assignedMusyrifName || (actor.role === 'pengurus' ? safeActorName : '')).trim().slice(0, 120);
  const safeParentUid = String(student.parentUid || (actor.role === 'orang_tua' ? callerUid : '')).trim().slice(0, 128);

  const rawReqData: Record<string, unknown> = {
    id,
    permissionNumber,
    studentId: String(student.id || '').trim().slice(0, 128),
    studentUid: safeStudentUid,
    studentName: String(student.fullName || '').trim().slice(0, 120),
    studentNis: String(student.nis || '').trim().slice(0, 40),
    dormitoryId: String(student.dormitoryId || '').trim().slice(0, 128),
    dormitoryName: String(student.dormitoryName || '').trim().slice(0, 100),
    categoryId: String(category.id || '').trim().slice(0, 128),
    categoryName: String(category.name || '').trim().slice(0, 100),
    reason: String(payload.reason || '').trim().slice(0, 500),
    destination: String(payload.destination || '').trim().slice(0, 160),
    plannedExitAt: String(payload.plannedExitAt || '').trim().slice(0, 40),
    plannedReturnAt: String(payload.plannedReturnAt || '').trim().slice(0, 40),
    originalReturnAt: String(payload.plannedReturnAt || '').trim().slice(0, 40),
    requiresParentApproval: Boolean(category.requiresParentApproval),
    requiresMudirApproval: Boolean(category.requiresMudirApproval),
    status: initialStatus,
    gateStatus: 'belum_keluar',
    createdByUid: callerUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const optionalStrings: Record<string, string> = {
    studentGrade: String(student.gradeLevel || '').trim().slice(0, 60),
    roomId: String(student.roomId || '').trim().slice(0, 128),
    roomName: String(student.roomName || '').trim().slice(0, 60),
    musyrifUid: safeMusyrifUid,
    musyrifName: safeMusyrifName,
    parentUid: safeParentUid,
    parentName: String(student.parentName || '').trim().slice(0, 120),
    categoryCode: String(category.code || '').trim().slice(0, 32),
    destinationAddress: String(payload.destinationAddress || '').trim().slice(0, 300),
    medicalComplaint: String(payload.medicalComplaint || '').trim().slice(0, 300),
    healthFacility: String(payload.healthFacility || '').trim().slice(0, 160),
    escortName: String(payload.escortName || '').trim().slice(0, 120),
    escortRelation: String(payload.escortRelation || '').trim().slice(0, 60),
    escortPhone: String(payload.escortPhone || '').trim().slice(0, 32),
    notes: String(payload.notes || '').trim().slice(0, 500),
    attachmentName: String(payload.attachmentName || '').trim().slice(0, 180),
    attachmentUrl: String(payload.attachmentUrl || '').trim().slice(0, 2000),
  };
  for (const [k, v] of Object.entries(optionalStrings)) {
    if (v.length > 0) rawReqData[k] = v;
  }

  const reqData = stripUndefined(rawReqData);

  const idRegex = /^[a-zA-Z0-9_-]+$/;
  const checkId = (v: unknown) => typeof v === 'string' && v.length >= 1 && v.length <= 128 && idRegex.test(v);
  const checkStr = (v: unknown, min: number, max: number) => typeof v === 'string' && v.length >= min && v.length <= max;

  const preflightFailures: string[] = [];
  if (!checkId(id)) preflightFailures.push('id');
  if (!checkStr(reqData.permissionNumber, 4, 64)) preflightFailures.push('permissionNumber');
  if (!checkId(reqData.studentId)) preflightFailures.push('studentId');
  if (!checkStr(reqData.studentUid, 1, 128)) preflightFailures.push('studentUid');
  if (!checkStr(reqData.studentName, 1, 120)) preflightFailures.push('studentName');
  if (!checkStr(reqData.studentNis, 1, 40)) preflightFailures.push('studentNis');
  if (!checkId(reqData.dormitoryId)) preflightFailures.push('dormitoryId');
  if (!checkStr(reqData.dormitoryName, 1, 100)) preflightFailures.push('dormitoryName');
  if (!checkId(reqData.categoryId)) preflightFailures.push('categoryId');
  if (!checkStr(reqData.categoryName, 1, 100)) preflightFailures.push('categoryName');
  if (!checkStr(reqData.reason, 1, 500)) preflightFailures.push('reason');
  if (!checkStr(reqData.destination, 1, 160)) preflightFailures.push('destination');
  if (!checkStr(reqData.plannedExitAt, 8, 40)) preflightFailures.push('plannedExitAt');
  if (!checkStr(reqData.plannedReturnAt, 8, 40)) preflightFailures.push('plannedReturnAt');
  if (!checkStr(reqData.originalReturnAt, 8, 40)) preflightFailures.push('originalReturnAt');
  if (reqData.originalReturnAt !== reqData.plannedReturnAt) preflightFailures.push('returnMismatch');
  if (!checkId(reqData.createdByUid)) preflightFailures.push('createdByUid');

  if (preflightFailures.length > 0) {
    throw new Error(`Data pengajuan izin belum lengkap atau tidak valid (${preflightFailures.join(', ')}).`);
  }

  try {
    await setDoc(doc(db, 'leave_requests', id), reqData);
  } catch (err) {
    const freshToken = await currentUser.getIdTokenResult().catch(() => null);
    const tokenEmail = typeof freshToken?.claims?.email === 'string' ? freshToken.claims.email.toLowerCase() : '';
    const diagSummary = [
      `ver=${String(freshToken?.claims?.email_verified)}`,
      `em=${tokenEmail === 'amihndyn@gmail.com' ? 'boot' : tokenEmail ? 'other' : 'none'}`,
      `uid=${callerUid === actor.uid ? 'match' : 'diff'}`,
      `role=${actor.role}`,
      `keys=${Object.keys(reqData).join('|')}`,
    ].join(',');
    console.error('Leave request create diagnostic:', diagSummary);
    handleFirestoreError(err, OperationType.CREATE, `leave_requests/${id} [${diagSummary}]`);
  }

  const histId = generateId('hst');
  try {
    await setDoc(
      doc(db, 'leave_status_histories', histId),
      stripUndefined({
        id: histId,
        requestId: id,
        permissionNumber,
        studentUid: safeStudentUid,
        parentUid: safeParentUid,
        musyrifUid: safeMusyrifUid,
        fromStatus: '',
        toStatus: initialStatus,
        actorUid: callerUid,
        actorName: safeActorName,
        actorRole: actor.role,
        note: payload.asDraft ? 'Disimpan sebagai draft.' : 'Pengajuan izin dikirim oleh pemohon.',
        createdAt: serverTimestamp(),
      }),
    );
  } catch (err) {
    console.warn('Leave status history write warning:', err);
  }

  if (!payload.asDraft && safeMusyrifUid) {
    await createNotification({
      recipientUid: safeMusyrifUid,
      title: `Pengajuan Izin Baru (${permissionNumber})`,
      message: `${student.fullName} mengajukan ${category.name} menuju ${payload.destination}.`,
      type: 'pengajuan_baru',
      requestId: id,
      permissionNumber,
    });
  }

  await logAudit(actor, 'CREATE_LEAVE_REQUEST', 'leave_requests', id, `Mengajukan izin ${permissionNumber} untuk ${student.fullName}`);
  return { id, permissionNumber };
}

export async function processLeaveDecision(
  actor: ActorInfo,
  req: LeaveRequest,
  decision: 'setuju' | 'tolak' | 'revisi',
  notes: string,
): Promise<LeaveStatus> {
  if (decision === 'tolak' && notes.trim().length < 3) {
    throw new Error('Alasan penolakan wajib diisi minimal 3 karakter.');
  }

  let nextStatus: LeaveStatus = req.status;
  let stage: LeaveApproval['stage'] = 'pengurus';

  if (actor.role === 'super_admin') {
    stage = 'super_admin';
  } else if (actor.role === 'kepala_asrama') {
    stage = 'kepala_asrama';
  } else if (actor.role === 'orang_tua') {
    stage = 'orang_tua';
  } else if (actor.role === 'pengurus') {
    stage = 'pengurus';
  } else {
    throw new Error('Role Anda tidak memiliki kewenangan untuk menyetujui izin.');
  }

  if (decision === 'tolak') {
    nextStatus = 'ditolak';
  } else if (decision === 'revisi') {
    nextStatus = 'perlu_revisi';
  } else {
    // Advance stage based on configured requirements
    if (req.status === 'menunggu_pengurus') {
      if (req.requiresParentApproval) {
        nextStatus = 'menunggu_orang_tua';
      } else if (req.requiresMudirApproval) {
        nextStatus = 'menunggu_kepala_asrama';
      } else {
        nextStatus = 'disetujui';
      }
    } else if (req.status === 'menunggu_orang_tua') {
      if (req.requiresMudirApproval) {
        nextStatus = 'menunggu_kepala_asrama';
      } else {
        nextStatus = 'disetujui';
      }
    } else if (req.status === 'menunggu_kepala_asrama') {
      nextStatus = 'disetujui';
    } else if (actor.role === 'super_admin') {
      nextStatus = 'disetujui';
    }
  }

  let qrToken: string | undefined = req.qrToken;
  if (nextStatus === 'disetujui' && !qrToken) {
    qrToken = generateQrToken();
  }

  try {
    const batch = writeBatch(db);
    const reqUpdate: Record<string, unknown> = {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    };
    if (decision === 'tolak') reqUpdate.rejectionReason = notes.trim();
    if (notes.trim()) reqUpdate.notes = notes.trim();
    if (nextStatus === 'disetujui' && qrToken) reqUpdate.qrToken = qrToken;

    batch.update(doc(db, 'leave_requests', req.id), reqUpdate);

    const approvalId = generateId('apr');
    batch.set(
      doc(db, 'leave_approvals', approvalId),
      stripUndefined({
        id: approvalId,
        requestId: req.id,
        permissionNumber: req.permissionNumber,
        studentUid: req.studentUid,
        parentUid: req.parentUid || '',
        musyrifUid: req.musyrifUid || '',
        stage,
        approverUid: actor.uid,
        approverName: actor.displayName.slice(0, 120),
        approverRole: actor.role,
        decision,
        notes: notes.trim().slice(0, 400),
        decidedAt: serverTimestamp(),
      }),
    );

    const histId = generateId('hst');
    batch.set(
      doc(db, 'leave_status_histories', histId),
      stripUndefined({
        id: histId,
        requestId: req.id,
        permissionNumber: req.permissionNumber,
        studentUid: req.studentUid,
        parentUid: req.parentUid || '',
        musyrifUid: req.musyrifUid || '',
        fromStatus: req.status,
        toStatus: nextStatus,
        actorUid: actor.uid,
        actorName: actor.displayName.slice(0, 120),
        actorRole: actor.role,
        note: (notes.trim() || `Keputusan ${decision} oleh ${actor.displayName}.`).slice(0, 400),
        createdAt: serverTimestamp(),
      }),
    );

    // Issue non-PII QR verification token when fully approved
    if (nextStatus === 'disetujui' && qrToken && !req.qrToken) {
      batch.set(doc(db, 'qr_tokens', qrToken), {
        token: qrToken,
        requestId: req.id,
        permissionNumber: req.permissionNumber,
        studentName: req.studentName,
        studentNis: req.studentNis,
        dormitoryName: req.dormitoryName,
        roomName: req.roomName || '',
        categoryName: req.categoryName,
        destination: req.destination,
        escortName: req.escortName || '',
        plannedExitAt: req.plannedExitAt,
        plannedReturnAt: req.plannedReturnAt,
        status: 'disetujui',
        gateStatus: 'belum_keluar',
        usedForCheckout: false,
        usedForCheckin: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();

    // Send targeted notifications
    if (nextStatus === 'menunggu_orang_tua' && req.parentUid) {
      await createNotification({
        recipientUid: req.parentUid,
        title: `Konfirmasi Izin Diperlukan (${req.permissionNumber})`,
        message: `Mohon konfirmasi pengajuan izin ${req.studentName} ke ${req.destination}.`,
        type: 'menunggu_orang_tua',
        requestId: req.id,
        permissionNumber: req.permissionNumber,
      });
    }
    if (req.studentUid) {
      await createNotification({
        recipientUid: req.studentUid,
        title:
          nextStatus === 'disetujui'
            ? `Surat Izin Diterbitkan (${req.permissionNumber})`
            : nextStatus === 'ditolak'
              ? `Pengajuan Ditolak (${req.permissionNumber})`
              : `Status Izin Diperbarui (${req.permissionNumber})`,
        message:
          nextStatus === 'disetujui'
            ? 'Seluruh persetujuan selesai. QR Code dan surat izin digital siap digunakan di gerbang.'
            : notes.trim() || `Status izin berubah menjadi ${nextStatus.replace(/_/g, ' ')}.`,
        type: nextStatus,
        requestId: req.id,
        permissionNumber: req.permissionNumber,
      });
    }

    await logAudit(actor, `DECISION_${decision.toUpperCase()}`, 'leave_requests', req.id, `${decision} pada izin ${req.permissionNumber} -> ${nextStatus}`);
    return nextStatus;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `leave_requests/${req.id}`);
  }
}

export async function cancelLeaveRequest(actor: ActorInfo, req: LeaveRequest, reason: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'leave_requests', req.id), {
      status: 'dibatalkan',
      notes: reason.trim() || 'Dibatalkan oleh pemohon.',
      updatedAt: serverTimestamp(),
    });
    const histId = generateId('hst');
    batch.set(
      doc(db, 'leave_status_histories', histId),
      stripUndefined({
        id: histId,
        requestId: req.id,
        permissionNumber: req.permissionNumber,
        studentUid: req.studentUid,
        parentUid: req.parentUid || '',
        musyrifUid: req.musyrifUid || '',
        fromStatus: req.status,
        toStatus: 'dibatalkan',
        actorUid: actor.uid,
        actorName: actor.displayName,
        actorRole: actor.role,
        note: reason.trim() || 'Dibatalkan oleh pemohon.',
        createdAt: serverTimestamp(),
      }),
    );
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `leave_requests/${req.id}`);
  }
}

export async function listRequestDetails(
  actor: ActorInfo,
  requestId: string,
): Promise<{ approvals: LeaveApproval[]; histories: LeaveStatusHistory[]; extensions: LeaveExtension[] }> {
  const scopeFilter: QueryConstraint[] = [where('requestId', '==', requestId)];
  if (actor.role === 'santri') scopeFilter.push(where('studentUid', '==', actor.uid));
  else if (actor.role === 'orang_tua') scopeFilter.push(where('parentUid', '==', actor.uid));
  else if (actor.role === 'pengurus') scopeFilter.push(where('musyrifUid', '==', actor.uid));

  const [aSnap, hSnap, eSnap] = await Promise.all([
    getDocs(query(collection(db, 'leave_approvals'), ...scopeFilter, limit(30))),
    getDocs(query(collection(db, 'leave_status_histories'), ...scopeFilter, limit(50))),
    getDocs(query(collection(db, 'leave_extensions'), ...scopeFilter, limit(20))),
  ]);

  return {
    approvals: aSnap.docs.map((d) => d.data() as LeaveApproval),
    histories: hSnap.docs.map((d) => d.data() as LeaveStatusHistory),
    extensions: eSnap.docs.map((d) => d.data() as LeaveExtension),
  };
}

// ---------------------------------------------------------------------------
// Leave Extensions (Preserves originalReturnAt!)
// ---------------------------------------------------------------------------
export async function requestLeaveExtension(
  actor: ActorInfo,
  req: LeaveRequest,
  requestedReturnAt: string,
  reason: string,
): Promise<string> {
  const id = generateId('ext');
  try {
    await setDoc(
      doc(db, 'leave_extensions', id),
      stripUndefined({
        id,
        requestId: req.id,
        permissionNumber: req.permissionNumber,
        studentId: req.studentId,
        studentUid: req.studentUid,
        studentName: req.studentName,
        parentUid: req.parentUid || '',
        musyrifUid: req.musyrifUid || '',
        previousReturnAt: req.plannedReturnAt,
        requestedReturnAt,
        reason,
        requestedByUid: actor.uid,
        requestedByName: actor.displayName,
        status: 'menunggu',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    if (req.musyrifUid) {
      await createNotification({
        recipientUid: req.musyrifUid,
        title: `Perpanjangan Izin (${req.permissionNumber})`,
        message: `${req.studentName} mengajukan perpanjangan waktu kembali: ${reason}`,
        type: 'perpanjangan',
        requestId: req.id,
        permissionNumber: req.permissionNumber,
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `leave_extensions/${id}`);
  }
}

export async function listExtensions(actor: ActorInfo): Promise<LeaveExtension[]> {
  const constraints: QueryConstraint[] = [];
  if (actor.role === 'pengurus') constraints.push(where('musyrifUid', '==', actor.uid));
  else if (actor.role === 'santri') constraints.push(where('studentUid', '==', actor.uid));
  else if (actor.role === 'orang_tua') constraints.push(where('parentUid', '==', actor.uid));
  constraints.push(limit(100));
  try {
    const snap = await getDocs(query(collection(db, 'leave_extensions'), ...constraints));
    return snap.docs.map((d) => d.data() as LeaveExtension);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'leave_extensions');
  }
}

export async function reviewLeaveExtension(
  actor: ActorInfo,
  ext: LeaveExtension,
  approved: boolean,
  reviewNote: string,
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'leave_extensions', ext.id), {
      status: approved ? 'disetujui' : 'ditolak',
      reviewedByUid: actor.uid,
      reviewedByName: actor.displayName,
      reviewNote: reviewNote.trim(),
      updatedAt: serverTimestamp(),
    });
    if (approved) {
      // NEVER overwrites originalReturnAt!
      batch.update(doc(db, 'leave_requests', ext.requestId), {
        plannedReturnAt: ext.requestedReturnAt,
        gateStatus: 'sedang_keluar',
        notes: `Perpanjangan disetujui hingga ${ext.requestedReturnAt}. ${reviewNote}`.trim(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    await logAudit(
      actor,
      approved ? 'APPROVE_EXTENSION' : 'REJECT_EXTENSION',
      'leave_extensions',
      ext.id,
      `${approved ? 'Menyetujui' : 'Menolak'} perpanjangan ${ext.permissionNumber}`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `leave_extensions/${ext.id}`);
  }
}

// ---------------------------------------------------------------------------
// Gate Operations: QR Verify, Atomic Check-Out & Atomic Check-In
// ---------------------------------------------------------------------------
async function writeGateLog(
  actor: ActorInfo,
  token: string,
  action: 'verify' | 'checkout' | 'checkin',
  result: 'berhasil' | 'ditolak',
  reason: string,
  permissionNumber?: string,
): Promise<void> {
  const id = generateId('gvl');
  try {
    await setDoc(
      doc(db, 'gate_verification_logs', id),
      stripUndefined({
        id,
        token: token.slice(0, 96) || 'unknown',
        permissionNumber,
        action,
        result,
        reason: reason.slice(0, 300),
        officerUid: actor.uid,
        officerName: actor.displayName,
        createdAt: serverTimestamp(),
      }),
    );
  } catch {
    // non-fatal
  }
}

export async function verifyQrToken(actor: ActorInfo, rawToken: string): Promise<QrToken | null> {
  const cleaned = rawToken.trim();
  if (!cleaned || cleaned.length < 4) return null;
  try {
    // Extract token if full URL was scanned
    const match = cleaned.match(/QR_[A-Za-z0-9]+/);
    const token = match ? match[0] : cleaned;
    const snap = await getDoc(doc(db, 'qr_tokens', token));
    if (!snap.exists()) {
      await writeGateLog(actor, token, 'verify', 'ditolak', 'QR Code tidak ditemukan atau tidak valid.');
      return null;
    }
    const data = snap.data() as QrToken;
    await writeGateLog(actor, token, 'verify', 'berhasil', 'QR Code terverifikasi.', data.permissionNumber);
    return data;
  } catch {
    return null;
  }
}

export async function performGateCheckOut(
  actor: ActorInfo,
  req: LeaveRequest,
  opts: { verifiedIdentity: boolean; verifiedEscort: boolean; note: string },
): Promise<void> {
  if (!opts.verifiedIdentity) {
    throw new Error('Identitas santri wajib diverifikasi sebelum check-out.');
  }
  const reqRef = doc(db, 'leave_requests', req.id);
  const qrRef = req.qrToken ? doc(db, 'qr_tokens', req.qrToken) : null;
  const studentRef = doc(db, 'students', req.studentId);
  const depId = generateId('dep');
  const nowIso = new Date().toISOString();

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(reqRef);
      if (!snap.exists()) throw new Error('Data izin tidak ditemukan.');
      const current = snap.data() as LeaveRequest;

      if (current.status !== 'disetujui') {
        throw new Error('Check-out ditolak: Izin belum disetujui sepenuhnya.');
      }
      if (current.gateStatus !== 'belum_keluar') {
        throw new Error('Check-out ditolak: Izin ini sudah pernah digunakan untuk check-out.');
      }

      if (qrRef) {
        const qSnap = await tx.get(qrRef);
        if (qSnap.exists() && (qSnap.data() as QrToken).usedForCheckout) {
          throw new Error('QR Code ini sudah pernah digunakan untuk check-out.');
        }
        if (qSnap.exists()) {
          tx.update(qrRef, {
            gateStatus: 'sedang_keluar',
            usedForCheckout: true,
            updatedAt: serverTimestamp(),
          });
        }
      }

      tx.update(reqRef, {
        gateStatus: 'sedang_keluar',
        actualExitAt: nowIso,
        exitOfficerUid: actor.uid,
        exitOfficerName: actor.displayName,
        notes: opts.note.trim() || current.notes || '',
        updatedAt: serverTimestamp(),
      });

      tx.update(studentRef, {
        status: 'di_luar',
        updatedAt: serverTimestamp(),
      });

      tx.set(
        doc(db, 'departure_records', depId),
        stripUndefined({
          id: depId,
          requestId: req.id,
          permissionNumber: req.permissionNumber,
          studentId: req.studentId,
          studentName: req.studentName,
          dormitoryName: req.dormitoryName,
          escortName: req.escortName || '',
          officerUid: actor.uid,
          officerName: actor.displayName,
          verifiedIdentity: opts.verifiedIdentity,
          verifiedEscort: opts.verifiedEscort,
          note: opts.note.trim() || '',
          departedAt: serverTimestamp(),
        }),
      );
    });

    await writeGateLog(actor, req.qrToken || req.permissionNumber, 'checkout', 'berhasil', 'Santri keluar pesantren.', req.permissionNumber);
    if (req.parentUid) {
      await createNotification({
        recipientUid: req.parentUid,
        title: `Santri Check-Out (${req.permissionNumber})`,
        message: `${req.studentName} telah keluar gerbang pesantren pada ${new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' }).format(new Date())} WIB.`,
        type: 'checkout',
        requestId: req.id,
        permissionNumber: req.permissionNumber,
      });
    }
    await logAudit(actor, 'GATE_CHECKOUT', 'leave_requests', req.id, `Check-out santri ${req.studentName} (${req.permissionNumber})`);
  } catch (err) {
    await writeGateLog(actor, req.qrToken || req.permissionNumber, 'checkout', 'ditolak', err instanceof Error ? err.message : 'Check-out gagal', req.permissionNumber);
    throw err;
  }
}

export async function performGateCheckIn(
  actor: ActorInfo,
  req: LeaveRequest,
  note: string,
): Promise<{ lateMinutes: number }> {
  const reqRef = doc(db, 'leave_requests', req.id);
  const qrRef = req.qrToken ? doc(db, 'qr_tokens', req.qrToken) : null;
  const studentRef = doc(db, 'students', req.studentId);
  const retId = generateId('ret');
  const now = new Date();
  const nowIso = now.toISOString();
  const lateMinutes = computeMinutesLate(req.plannedReturnAt, now);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(reqRef);
      if (!snap.exists()) throw new Error('Data izin tidak ditemukan.');
      const current = snap.data() as LeaveRequest;

      if (current.gateStatus === 'sudah_kembali') {
        throw new Error('Check-in ditolak: Santri sudah tercatat kembali.');
      }
      if (!['sedang_keluar', 'terlambat_kembali', 'perlu_tindak_lanjut'].includes(current.gateStatus)) {
        throw new Error('Check-in ditolak: Santri belum tercatat check-out.');
      }

      if (qrRef) {
        const qSnap = await tx.get(qrRef);
        if (qSnap.exists()) {
          tx.update(qrRef, {
            gateStatus: 'sudah_kembali',
            usedForCheckin: true,
            updatedAt: serverTimestamp(),
          });
        }
      }

      tx.update(reqRef, {
        gateStatus: 'sudah_kembali',
        actualReturnAt: nowIso,
        returnOfficerUid: actor.uid,
        returnOfficerName: actor.displayName,
        lateMinutes,
        notes: note.trim() || current.notes || '',
        updatedAt: serverTimestamp(),
      });

      tx.update(studentRef, {
        status: 'aktif',
        updatedAt: serverTimestamp(),
      });

      tx.set(
        doc(db, 'return_records', retId),
        stripUndefined({
          id: retId,
          requestId: req.id,
          permissionNumber: req.permissionNumber,
          studentId: req.studentId,
          studentName: req.studentName,
          dormitoryName: req.dormitoryName,
          officerUid: actor.uid,
          officerName: actor.displayName,
          plannedReturnAt: current.plannedReturnAt,
          returnedAt: serverTimestamp(),
          lateMinutes,
          note: note.trim() || '',
        }),
      );
    });

    await writeGateLog(actor, req.qrToken || req.permissionNumber, 'checkin', 'berhasil', lateMinutes > 0 ? `Kembali terlambat ${lateMinutes} menit.` : 'Kembali tepat waktu.', req.permissionNumber);
    if (req.parentUid) {
      await createNotification({
        recipientUid: req.parentUid,
        title: `Santri Kembali (${req.permissionNumber})`,
        message: `${req.studentName} telah kembali ke pesantren${lateMinutes > 0 ? ` (terlambat ${lateMinutes} menit)` : ' tepat waktu'}.`,
        type: 'checkin',
        requestId: req.id,
        permissionNumber: req.permissionNumber,
      });
    }
    await logAudit(actor, 'GATE_CHECKIN', 'leave_requests', req.id, `Check-in santri ${req.studentName} (${req.permissionNumber}), telat=${lateMinutes}m`);
    return { lateMinutes };
  } catch (err) {
    await writeGateLog(actor, req.qrToken || req.permissionNumber, 'checkin', 'ditolak', err instanceof Error ? err.message : 'Check-in gagal', req.permissionNumber);
    throw err;
  }
}

export async function markOverdueOrFollowUp(
  actor: ActorInfo,
  req: LeaveRequest,
  gateStatus: 'terlambat_kembali' | 'perlu_tindak_lanjut',
  note: string,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'leave_requests', req.id), {
      gateStatus,
      notes: note.trim() || req.notes || '',
      updatedAt: serverTimestamp(),
    });
    if (req.musyrifUid) {
      await createNotification({
        recipientUid: req.musyrifUid,
        title: `Tindak Lanjut Keterlambatan (${req.permissionNumber})`,
        message: `${req.studentName} berstatus ${gateStatus.replace(/_/g, ' ')}. ${note}`,
        type: 'terlambat',
        requestId: req.id,
        permissionNumber: req.permissionNumber,
      });
    }
    await logAudit(actor, 'MARK_OVERDUE', 'leave_requests', req.id, `Menandai ${req.permissionNumber} sebagai ${gateStatus}`);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `leave_requests/${req.id}`);
  }
}

// ---------------------------------------------------------------------------
// Gate Logs, Audit Logs & Reports Readers
// ---------------------------------------------------------------------------
export async function listDepartureRecords(): Promise<DepartureRecord[]> {
  const snap = await getDocs(query(collection(db, 'departure_records'), limit(200)));
  return snap.docs.map((d) => d.data() as DepartureRecord);
}

export async function listReturnRecords(): Promise<ReturnRecord[]> {
  const snap = await getDocs(query(collection(db, 'return_records'), limit(200)));
  return snap.docs.map((d) => d.data() as ReturnRecord);
}

export async function listGateLogs(): Promise<GateVerificationLog[]> {
  const snap = await getDocs(query(collection(db, 'gate_verification_logs'), limit(100)));
  return snap.docs.map((d) => d.data() as GateVerificationLog);
}

export async function listAuditLogs(): Promise<AuditLog[]> {
  const snap = await getDocs(query(collection(db, 'audit_logs'), limit(150)));
  return snap.docs.map((d) => d.data() as AuditLog);
}

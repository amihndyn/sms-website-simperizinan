import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { Download, Plus, Upload, Archive, UserPlus, Link2 } from 'lucide-react';
import type {
  Dormitory,
  Employee,
  LeaveCategory,
  ParentRecord,
  Room,
  Student,
  UserProfile,
  UserRole,
} from '../../lib/types';
import {
  archiveStudent,
  linkParentToStudent,
  provisionUserAccount,
  saveDormitory,
  saveLeaveCategory,
  saveRoom,
  saveStudent,
  toggleUserActive,
} from '../../services/sipesanService';
import { exportStudentsToExcel, parseStudentsSpreadsheet } from '../../services/exportService';
import { getFriendlyErrorMessage } from '../../lib/firebase';
import {
  createUserAccountSchema,
  dormitorySchema,
  leaveCategorySchema,
  roomSchema,
  studentSchema,
} from '../../lib/validation';
import { ROLE_LABELS } from '../../lib/utils';
import { useToast } from '../../context/ToastContext';
import {
  Button,
  Card,
  EmptyState,
  FieldLabel,
  Input,
  Modal,
  PageHeader,
  Select,
} from '../ui/Primitives';

type MasterTab = 'santri' | 'asrama' | 'kategori' | 'akun' | 'relasi';

export function MasterDataPage({
  profile,
  role,
  students,
  dormitories,
  rooms,
  categories,
  users,
  employees,
  parents,
  onRefresh,
}: {
  profile: UserProfile;
  role: UserRole;
  students: Student[];
  dormitories: Dormitory[];
  rooms: Room[];
  categories: LeaveCategory[];
  users: UserProfile[];
  employees: Employee[];
  parents: ParentRecord[];
  onRefresh: () => Promise<void>;
}) {
  const { showToast } = useToast();
  const isAdmin = role === 'super_admin';
  const [tab, setTab] = useState<MasterTab>('santri');
  const [search, setSearch] = useState('');
  const [dormFilter, setDormFilter] = useState('semua');
  const [saving, setSaving] = useState(false);

  // Modals
  const [studentModal, setStudentModal] = useState(false);
  const [dormModal, setDormModal] = useState(false);
  const [roomModal, setRoomModal] = useState(false);
  const [catModal, setCatModal] = useState(false);
  const [acctModal, setAcctModal] = useState(false);

  // Student form
  const [sForm, setSForm] = useState({
    nis: '',
    fullName: '',
    gender: 'putra' as 'putra' | 'putri',
    gradeLevel: 'X',
    entryYear: String(new Date().getFullYear()),
    dormitoryId: '',
    roomId: '',
    parentName: '',
    parentWhatsapp: '',
    assignedMusyrifUid: '',
    userUid: '',
  });

  // Dorm form
  const [dForm, setDForm] = useState({ code: '', name: '', gender: 'putra' as 'putra' | 'putri', headName: '', capacity: 60 });
  // Room form
  const [rForm, setRForm] = useState({ dormitoryId: '', buildingName: '', roomNumber: '', capacity: 12, musyrifUid: '' });
  // Category form
  const [cForm, setCForm] = useState({
    code: '',
    name: '',
    description: '',
    maxDurationHours: 24,
    requiresDocument: false,
    requiresParentApproval: true,
    requiresMudirApproval: true,
    requiresEscort: false,
  });
  // Account form
  const [aForm, setAForm] = useState({
    displayName: '',
    email: '',
    password: '',
    role: 'pengurus' as UserRole,
    phone: '',
    position: '',
  });
  // Relation form
  const [relForm, setRelForm] = useState({ parentUid: '', studentId: '', relationship: 'Orang Tua' });

  const actor = { uid: profile.uid, displayName: profile.displayName, role };

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (dormFilter !== 'semua' && s.dormitoryId !== dormFilter) return false;
      if (!q) return true;
      return s.fullName.toLowerCase().includes(q) || s.nis.toLowerCase().includes(q);
    });
  }, [students, search, dormFilter]);

  const musyrifOptions = useMemo(
    () => users.filter((u) => u.role === 'pengurus' || u.role === 'kepala_asrama'),
    [users],
  );
  const parentUsers = useMemo(() => users.filter((u) => u.role === 'orang_tua'), [users]);
  const studentUsers = useMemo(() => users.filter((u) => u.role === 'santri'), [users]);

  async function handleSaveStudent(e: FormEvent) {
    e.preventDefault();
    const dorm = dormitories.find((d) => d.id === sForm.dormitoryId);
    const room = rooms.find((r) => r.id === sForm.roomId);
    if (!dorm || !room) {
      showToast('Pilih asrama dan kamar terlebih dahulu.', 'error');
      return;
    }
    const parsed = studentSchema.safeParse({
      ...sForm,
      status: 'aktif',
    });
    if (!parsed.success) {
      showToast(parsed.error.issues[0]?.message || 'Periksa kembali data santri.', 'error');
      return;
    }
    const musyrif = musyrifOptions.find((u) => u.uid === parsed.data.assignedMusyrifUid);
    setSaving(true);
    try {
      await saveStudent(actor, {
        ...parsed.data,
        dormitoryName: dorm.name,
        roomName: room.roomNumber,
        assignedMusyrifName: musyrif?.displayName || '',
        status: 'aktif',
      });
      showToast(`Data santri ${parsed.data.fullName} disimpan.`);
      setSForm({
        nis: '',
        fullName: '',
        gender: 'putra',
        gradeLevel: 'X',
        entryYear: String(new Date().getFullYear()),
        dormitoryId: dorm.id,
        roomId: room.id,
        parentName: '',
        parentWhatsapp: '',
        assignedMusyrifUid: '',
        userUid: '',
      });
      setStudentModal(false);
      await onRefresh();
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleImportStudents(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (dormitories.length === 0 || rooms.length === 0) {
      showToast('Buat minimal 1 Asrama dan 1 Kamar sebelum import santri.', 'error');
      return;
    }
    setSaving(true);
    try {
      const rows = await parseStudentsSpreadsheet(file);
      if (rows.length === 0) {
        showToast('Tidak ada baris valid (butuh kolom NIS dan Nama).', 'error');
        return;
      }
      const defDorm = dormitories[0];
      const defRoom = rooms.find((r) => r.dormitoryId === defDorm.id) || rooms[0];
      for (const row of rows.slice(0, 100)) {
        await saveStudent(actor, {
          nis: row.nis,
          fullName: row.fullName,
          gender: row.gender,
          gradeLevel: row.gradeLevel,
          entryYear: row.entryYear || '',
          dormitoryId: defDorm.id,
          dormitoryName: defDorm.name,
          roomId: defRoom.id,
          roomName: defRoom.roomNumber,
          parentName: row.parentName || '',
          parentWhatsapp: row.parentWhatsapp || '',
          status: 'aktif',
        });
      }
      showToast(`Berhasil mengimpor ${Math.min(rows.length, 100)} data santri.`);
      await onRefresh();
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSaving(false);
      e.target.value = '';
    }
  }

  async function handleSaveDorm(e: FormEvent) {
    e.preventDefault();
    const parsed = dormitorySchema.safeParse({ ...dForm, status: 'aktif' });
    if (!parsed.success) {
      showToast(parsed.error.issues[0]?.message || 'Periksa kembali data asrama.', 'error');
      return;
    }
    setSaving(true);
    try {
      await saveDormitory(actor, parsed.data);
      showToast(`Asrama ${parsed.data.name} ditambahkan.`);
      setDForm({ code: '', name: '', gender: 'putra', headName: '', capacity: 60 });
      setDormModal(false);
      await onRefresh();
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveRoom(e: FormEvent) {
    e.preventDefault();
    const dorm = dormitories.find((d) => d.id === rForm.dormitoryId);
    if (!dorm) {
      showToast('Pilih asrama terlebih dahulu.', 'error');
      return;
    }
    const parsed = roomSchema.safeParse(rForm);
    if (!parsed.success) {
      showToast(parsed.error.issues[0]?.message || 'Periksa kembali data kamar.', 'error');
      return;
    }
    const musyrif = musyrifOptions.find((u) => u.uid === parsed.data.musyrifUid);
    setSaving(true);
    try {
      await saveRoom(actor, {
        ...parsed.data,
        dormitoryName: dorm.name,
        musyrifName: musyrif?.displayName || '',
      });
      showToast(`Kamar ${parsed.data.roomNumber} ditambahkan.`);
      setRForm({ dormitoryId: dorm.id, buildingName: '', roomNumber: '', capacity: 12, musyrifUid: '' });
      setRoomModal(false);
      await onRefresh();
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveCat(e: FormEvent) {
    e.preventDefault();
    const parsed = leaveCategorySchema.safeParse({ ...cForm, isActive: true });
    if (!parsed.success) {
      showToast(parsed.error.issues[0]?.message || 'Periksa kembali data kategori izin.', 'error');
      return;
    }
    setSaving(true);
    try {
      await saveLeaveCategory(actor, parsed.data);
      showToast(`Kategori izin ${parsed.data.name} disimpan.`);
      setCForm({
        code: '',
        name: '',
        description: '',
        maxDurationHours: 24,
        requiresDocument: false,
        requiresParentApproval: true,
        requiresMudirApproval: true,
        requiresEscort: false,
      });
      setCatModal(false);
      await onRefresh();
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateAccount(e: FormEvent) {
    e.preventDefault();
    const parsed = createUserAccountSchema.safeParse(aForm);
    if (!parsed.success) {
      showToast(parsed.error.issues[0]?.message || 'Periksa kembali data akun.', 'error');
      return;
    }
    setSaving(true);
    try {
      await provisionUserAccount(actor, parsed.data);
      showToast(`Akun ${parsed.data.email} (${ROLE_LABELS[parsed.data.role]}) berhasil dibuat.`);
      setAcctModal(false);
      setAForm({ displayName: '', email: '', password: '', role: 'pengurus', phone: '', position: '' });
      await onRefresh();
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleLinkParent(e: FormEvent) {
    e.preventDefault();
    const pUser = parentUsers.find((u) => u.uid === relForm.parentUid);
    const st = students.find((s) => s.id === relForm.studentId);
    if (!pUser || !st) {
      showToast('Pilih akun orang tua dan santri.', 'error');
      return;
    }
    setSaving(true);
    try {
      await linkParentToStudent(actor, pUser.uid, pUser.displayName, st.id, st.fullName, relForm.relationship);
      showToast(`${pUser.displayName} berhasil dihubungkan ke ${st.fullName}.`);
      await onRefresh();
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  }

  const tabs: { key: MasterTab; label: string }[] = [
    { key: 'santri', label: `Santri (${students.length})` },
    { key: 'asrama', label: `Asrama & Kamar (${dormitories.length})` },
    { key: 'kategori', label: `Kategori Izin (${categories.length})` },
    ...(isAdmin || role === 'kepala_asrama'
      ? [
          { key: 'akun' as MasterTab, label: `Akun & Role (${users.length})` },
          { key: 'relasi' as MasterTab, label: 'Relasi Ortu–Santri' },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Master Data Pesantren"
        description="Kelola data santri, asrama, kamar, kategori perizinan, akun pengguna, dan relasi orang tua."
      />

      <div className="flex gap-1.5 overflow-x-auto border-b border-[#E5DFD3] pb-3">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`rounded-lg px-4 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              tab === t.key ? 'bg-[#243B64] text-white' : 'bg-white text-[#5C6370] border border-[#E5DFD3] hover:text-[#243B64]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* SANTRI TAB */}
      {tab === 'santri' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-1 gap-2.5 max-w-xl">
              <Input
                placeholder="Cari nama atau NIS santri..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <Select value={dormFilter} onChange={(e) => setDormFilter(e.target.value)} className="w-48">
                <option value="semua">Semua Asrama</option>
                {dormitories.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </Select>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => exportStudentsToExcel(filteredStudents)}>
                <Download className="h-4 w-4" />
                Ekspor Excel
              </Button>
              {isAdmin && (
                <>
                  <label className="inline-flex min-h-[34px] cursor-pointer items-center gap-2 rounded-lg border border-[#D8D2C6] bg-white px-3 py-1.5 text-xs font-medium text-[#30343B] hover:bg-[#F2F3F5]">
                    <Upload className="h-4 w-4" />
                    Import CSV/XLSX
                    <input type="file" accept=".xlsx,.xls,.csv" onChange={handleImportStudents} className="hidden" />
                  </label>
                  <Button
                    size="sm"
                    onClick={() => {
                      const defaultDormId = dormitories[0]?.id || '';
                      const matchedRoom = rooms.find((r) => r.dormitoryId === defaultDormId);
                      setSForm((f) => ({
                        ...f,
                        dormitoryId: defaultDormId,
                        roomId: matchedRoom?.id || rooms[0]?.id || '',
                      }));
                      setStudentModal(true);
                    }}
                  >
                    <Plus className="h-4 w-4" />
                    Tambah Santri
                  </Button>
                </>
              )}
            </div>
          </div>

          <Card>
            {filteredStudents.length === 0 ? (
              <EmptyState
                icon={<Plus className="h-5 w-5" />}
                title="Belum Ada Data Santri"
                description="Tambahkan asrama dan kamar terlebih dahulu, lalu input atau impor data santri melalui Excel/CSV."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#EFEAE0] bg-[#FAF8F4] text-xs font-medium text-[#5C6370]">
                      <th className="px-5 py-3">NIS / Nama Santri</th>
                      <th className="px-4 py-3">Kelas</th>
                      <th className="px-4 py-3">Asrama / Kamar</th>
                      <th className="px-4 py-3">Musyrif</th>
                      <th className="px-4 py-3">Status</th>
                      {isAdmin && <th className="px-5 py-3 text-right">Aksi</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEAE0]">
                    {filteredStudents.map((s) => (
                      <tr key={s.id} className="hover:bg-[#FAF8F4]">
                        <td className="px-5 py-3">
                          <p className="font-medium text-[#30343B]">{s.fullName}</p>
                          <p className="font-mono text-[11px] text-[#5C6370] tabular-nums">{s.nis} · {s.gender}</p>
                        </td>
                        <td className="px-4 py-3 text-[#5C6370]">{s.gradeLevel}</td>
                        <td className="px-4 py-3 text-[#30343B]">{s.dormitoryName} · {s.roomName}</td>
                        <td className="px-4 py-3 text-[#5C6370]">{s.assignedMusyrifName || '-'}</td>
                        <td className="px-4 py-3">
                          <span className="rounded-md bg-[#F2F3F5] px-2.5 py-1 text-xs font-medium text-[#243B64]">
                            {s.status === 'di_luar' ? 'Di Luar' : s.status === 'arsip' ? 'Arsip' : 'Aktif'}
                          </span>
                        </td>
                        {isAdmin && (
                          <td className="px-5 py-3 text-right">
                            {s.status !== 'arsip' && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={async () => {
                                  await archiveStudent(actor, s.id, s.fullName);
                                  showToast(`Santri ${s.fullName} diarsipkan.`, 'gold');
                                  await onRefresh();
                                }}
                              >
                                <Archive className="h-3.5 w-3.5" />
                                Arsip
                              </Button>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* ASRAMA & KAMAR TAB */}
      {tab === 'asrama' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#243B64]">Daftar Asrama</h2>
              {isAdmin && (
                <Button size="sm" onClick={() => setDormModal(true)}>
                  <Plus className="h-4 w-4" />
                  Tambah Asrama
                </Button>
              )}
            </div>
            {dormitories.length === 0 ? (
              <p className="text-xs text-[#5C6370]">Belum ada asrama terdaftar.</p>
            ) : (
              <div className="divide-y divide-[#EFEAE0]">
                {dormitories.map((d) => (
                  <div key={d.id} className="flex items-center justify-between py-3 text-sm">
                    <div>
                      <p className="font-medium text-[#30343B]">{d.name} ({d.code})</p>
                      <p className="text-xs text-[#5C6370]">
                        {d.gender === 'putri' ? 'Putri' : 'Putra'} · Kapasitas {d.capacity || 0} santri
                      </p>
                    </div>
                    <span className="text-xs text-[#243B64] font-medium">{d.headName || '-'}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#243B64]">Daftar Kamar</h2>
              {isAdmin && dormitories.length > 0 && (
                <Button
                  size="sm"
                  onClick={() => {
                    setRForm((f) => ({ ...f, dormitoryId: dormitories[0]?.id || '' }));
                    setRoomModal(true);
                  }}
                >
                  <Plus className="h-4 w-4" />
                  Tambah Kamar
                </Button>
              )}
            </div>
            {rooms.length === 0 ? (
              <p className="text-xs text-[#5C6370]">Belum ada kamar terdaftar.</p>
            ) : (
              <div className="divide-y divide-[#EFEAE0]">
                {rooms.map((r) => (
                  <div key={r.id} className="flex items-center justify-between py-3 text-sm">
                    <div>
                      <p className="font-medium text-[#30343B]">Kamar {r.roomNumber}</p>
                      <p className="text-xs text-[#5C6370]">
                        {r.dormitoryName} {r.buildingName ? `· ${r.buildingName}` : ''} · Kapasitas {r.capacity}
                      </p>
                    </div>
                    <span className="text-xs text-[#5C6370]">{r.musyrifName || '-'}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* KATEGORI IZIN TAB */}
      {tab === 'kategori' && (
        <div className="space-y-4">
          {isAdmin && (
            <div className="flex justify-end">
              <Button size="sm" onClick={() => setCatModal(true)}>
                <Plus className="h-4 w-4" />
                Tambah Kategori Izin
              </Button>
            </div>
          )}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {categories.map((c) => (
              <Card key={c.id} className="p-5 flex flex-col justify-between gap-4">
                <div>
                  <p className="font-mono text-xs text-[#9B7E45]">{c.code}</p>
                  <h3 className="mt-0.5 text-base font-semibold text-[#243B64]">{c.name}</h3>
                  <p className="mt-1 text-xs text-[#5C6370]">{c.description || '-'}</p>
                </div>
                <div className="border-t border-[#EFEAE0] pt-3 text-xs text-[#30343B] space-y-1 tabular-nums">
                  <p>Durasi maksimal: <span className="font-medium">{c.maxDurationHours} jam</span></p>
                  <p>Konfirmasi Orang Tua: <span className="font-medium">{c.requiresParentApproval ? 'Wajib' : 'Tidak Wajib'}</span></p>
                  <p>Persetujuan Mudir: <span className="font-medium">{c.requiresMudirApproval ? 'Wajib' : 'Opsional'}</span></p>
                  <p>Pendamping: <span className="font-medium">{c.requiresEscort ? 'Wajib' : 'Opsional'}</span></p>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* AKUN & ROLE TAB */}
      {tab === 'akun' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-[#5C6370]">
              Pembuatan akun menggunakan Firebase Authentication (Email & Password). Pengguna diminta mengganti password sementara pada login pertama.
            </p>
            {isAdmin && (
              <Button size="sm" onClick={() => setAcctModal(true)}>
                <UserPlus className="h-4 w-4" />
                Buat Akun Baru
              </Button>
            )}
          </div>

          <Card>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left text-sm">
                <thead>
                  <tr className="border-b border-[#EFEAE0] bg-[#FAF8F4] text-xs font-medium text-[#5C6370]">
                    <th className="px-5 py-3">Nama & Email</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Status</th>
                    {isAdmin && <th className="px-5 py-3 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEAE0]">
                  {users.map((u) => (
                    <tr key={u.uid} className="hover:bg-[#FAF8F4]">
                      <td className="px-5 py-3">
                        <p className="font-medium text-[#30343B]">{u.displayName}</p>
                        <p className="text-xs text-[#5C6370]">{u.email}</p>
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-[#243B64]">{ROLE_LABELS[u.role]}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                            u.isActive ? 'bg-[#EDF1F7] text-[#243B64]' : 'bg-[#FDF2F2] text-[#9B2C2C]'
                          }`}
                        >
                          {u.isActive ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      {isAdmin && (
                        <td className="px-5 py-3 text-right">
                          {u.uid !== profile.uid && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={async () => {
                                await toggleUserActive(actor, u.uid, !u.isActive, u.role);
                                showToast(`Status akun ${u.displayName} diperbarui.`);
                                await onRefresh();
                              }}
                            >
                              {u.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                            </Button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          <div className="grid gap-4 sm:grid-cols-2 text-xs text-[#5C6370]">
            <Card className="p-4">Total pegawai tercatat: <span className="font-semibold text-[#243B64] tabular-nums">{employees.length}</span></Card>
            <Card className="p-4">Total orang tua tercatat: <span className="font-semibold text-[#243B64] tabular-nums">{parents.length}</span></Card>
          </div>
        </div>
      )}

      {/* RELASI ORANG TUA - SANTRI TAB */}
      {tab === 'relasi' && (
        <Card className="p-6 max-w-2xl space-y-4">
          <div className="flex items-center gap-2 text-[#243B64]">
            <Link2 className="h-4 w-4" />
            <h2 className="text-sm font-semibold">Hubungkan Akun Orang Tua dengan Santri</h2>
          </div>
          <p className="text-xs text-[#5C6370]">
            Satu akun orang tua dapat terhubung ke beberapa anak. Orang tua hanya dapat melihat dan menyetujui izin anak yang telah dihubungkan di sini.
          </p>
          <form onSubmit={handleLinkParent} className="space-y-4">
            <div>
              <FieldLabel required>Akun Orang Tua / Wali</FieldLabel>
              <Select value={relForm.parentUid} onChange={(e) => setRelForm((f) => ({ ...f, parentUid: e.target.value }))} required>
                <option value="">-- Pilih Akun Orang Tua --</option>
                {parentUsers.map((u) => (
                  <option key={u.uid} value={u.uid}>{u.displayName} ({u.email})</option>
                ))}
              </Select>
            </div>
            <div>
              <FieldLabel required>Data Santri</FieldLabel>
              <Select value={relForm.studentId} onChange={(e) => setRelForm((f) => ({ ...f, studentId: e.target.value }))} required>
                <option value="">-- Pilih Santri --</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>{s.fullName} (NIS {s.nis})</option>
                ))}
              </Select>
            </div>
            <div>
              <FieldLabel required>Hubungan</FieldLabel>
              <Input
                value={relForm.relationship}
                onChange={(e) => setRelForm((f) => ({ ...f, relationship: e.target.value }))}
                placeholder="Ayah / Ibu / Wali"
                required
              />
            </div>
            <Button type="submit" loading={saving}>Hubungkan Akun</Button>
          </form>
        </Card>
      )}

      {/* MODALS */}
      <Modal open={studentModal} onClose={() => setStudentModal(false)} title="Tambah Data Santri">
        <form onSubmit={handleSaveStudent} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <FieldLabel required>NIS</FieldLabel>
              <Input placeholder="Contoh: 2026001" value={sForm.nis} onChange={(e) => setSForm((f) => ({ ...f, nis: e.target.value }))} required />
            </div>
            <div>
              <FieldLabel required>Nama Lengkap</FieldLabel>
              <Input placeholder="Nama lengkap santri" value={sForm.fullName} onChange={(e) => setSForm((f) => ({ ...f, fullName: e.target.value }))} required />
            </div>
            <div>
              <FieldLabel>Jenis Kelamin</FieldLabel>
              <Select value={sForm.gender} onChange={(e) => setSForm((f) => ({ ...f, gender: e.target.value as 'putra' | 'putri' }))}>
                <option value="putra">Putra</option>
                <option value="putri">Putri</option>
              </Select>
            </div>
            <div>
              <FieldLabel required>Kelas / Jenjang</FieldLabel>
              <Input placeholder="Contoh: X / VII / 1A" value={sForm.gradeLevel} onChange={(e) => setSForm((f) => ({ ...f, gradeLevel: e.target.value }))} required />
            </div>
            <div>
              <FieldLabel required>Asrama</FieldLabel>
              <Select
                value={sForm.dormitoryId}
                onChange={(e) => {
                  const nextDormId = e.target.value;
                  const firstRoom = rooms.find((r) => r.dormitoryId === nextDormId);
                  setSForm((f) => ({ ...f, dormitoryId: nextDormId, roomId: firstRoom?.id || '' }));
                }}
                required
              >
                <option value="">-- Pilih --</option>
                {dormitories.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </Select>
            </div>
            <div>
              <FieldLabel required>Kamar</FieldLabel>
              <Select value={sForm.roomId} onChange={(e) => setSForm((f) => ({ ...f, roomId: e.target.value }))} required>
                <option value="">-- Pilih --</option>
                {rooms.filter((r) => !sForm.dormitoryId || r.dormitoryId === sForm.dormitoryId).map((r) => (
                  <option key={r.id} value={r.id}>{r.roomNumber} ({r.dormitoryName})</option>
                ))}
              </Select>
            </div>
            <div>
              <FieldLabel>Musyrif / Pengurus</FieldLabel>
              <Select value={sForm.assignedMusyrifUid} onChange={(e) => setSForm((f) => ({ ...f, assignedMusyrifUid: e.target.value }))}>
                <option value="">-- Opsional --</option>
                {musyrifOptions.map((u) => <option key={u.uid} value={u.uid}>{u.displayName}</option>)}
              </Select>
            </div>
            <div>
              <FieldLabel>Akun Login Santri</FieldLabel>
              <Select value={sForm.userUid} onChange={(e) => setSForm((f) => ({ ...f, userUid: e.target.value }))}>
                <option value="">-- Opsional --</option>
                {studentUsers.map((u) => <option key={u.uid} value={u.uid}>{u.displayName} ({u.email})</option>)}
              </Select>
            </div>
            <div>
              <FieldLabel>Nama Orang Tua</FieldLabel>
              <Input placeholder="Nama ayah / ibu / wali" value={sForm.parentName} onChange={(e) => setSForm((f) => ({ ...f, parentName: e.target.value }))} />
            </div>
            <div>
              <FieldLabel>WhatsApp Orang Tua</FieldLabel>
              <Input placeholder="0812xxxxxxxx" maxLength={32} value={sForm.parentWhatsapp} onChange={(e) => setSForm((f) => ({ ...f, parentWhatsapp: e.target.value }))} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setStudentModal(false)}>Batal</Button>
            <Button type="submit" loading={saving}>Simpan Santri</Button>
          </div>
        </form>
      </Modal>

      <Modal open={dormModal} onClose={() => setDormModal(false)} title="Tambah Asrama" maxWidth="max-w-md">
        <form onSubmit={handleSaveDorm} className="space-y-4">
          <div>
            <FieldLabel required>Kode Asrama</FieldLabel>
            <Input placeholder="ASR-A" value={dForm.code} onChange={(e) => setDForm((f) => ({ ...f, code: e.target.value }))} required />
          </div>
          <div>
            <FieldLabel required>Nama Asrama</FieldLabel>
            <Input placeholder="Asrama Abu Bakar" value={dForm.name} onChange={(e) => setDForm((f) => ({ ...f, name: e.target.value }))} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel>Kategori</FieldLabel>
              <Select value={dForm.gender} onChange={(e) => setDForm((f) => ({ ...f, gender: e.target.value as 'putra' | 'putri' }))}>
                <option value="putra">Putra</option>
                <option value="putri">Putri</option>
              </Select>
            </div>
            <div>
              <FieldLabel>Kapasitas</FieldLabel>
              <Input type="number" min={0} value={dForm.capacity} onChange={(e) => setDForm((f) => ({ ...f, capacity: Number(e.target.value) }))} />
            </div>
          </div>
          <div>
            <FieldLabel>Kepala Asrama</FieldLabel>
            <Input value={dForm.headName} onChange={(e) => setDForm((f) => ({ ...f, headName: e.target.value }))} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setDormModal(false)}>Batal</Button>
            <Button type="submit" loading={saving}>Simpan</Button>
          </div>
        </form>
      </Modal>

      <Modal open={roomModal} onClose={() => setRoomModal(false)} title="Tambah Kamar" maxWidth="max-w-md">
        <form onSubmit={handleSaveRoom} className="space-y-4">
          <div>
            <FieldLabel required>Asrama</FieldLabel>
            <Select value={rForm.dormitoryId} onChange={(e) => setRForm((f) => ({ ...f, dormitoryId: e.target.value }))} required>
              {dormitories.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel required>Nomor Kamar</FieldLabel>
              <Input placeholder="A-101" value={rForm.roomNumber} onChange={(e) => setRForm((f) => ({ ...f, roomNumber: e.target.value }))} required />
            </div>
            <div>
              <FieldLabel required>Kapasitas</FieldLabel>
              <Input type="number" min={1} value={rForm.capacity} onChange={(e) => setRForm((f) => ({ ...f, capacity: Number(e.target.value) }))} required />
            </div>
          </div>
          <div>
            <FieldLabel>Gedung</FieldLabel>
            <Input placeholder="Gedung Timur" value={rForm.buildingName} onChange={(e) => setRForm((f) => ({ ...f, buildingName: e.target.value }))} />
          </div>
          <div>
            <FieldLabel>Musyrif Kamar</FieldLabel>
            <Select value={rForm.musyrifUid} onChange={(e) => setRForm((f) => ({ ...f, musyrifUid: e.target.value }))}>
              <option value="">-- Opsional --</option>
              {musyrifOptions.map((u) => <option key={u.uid} value={u.uid}>{u.displayName}</option>)}
            </Select>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setRoomModal(false)}>Batal</Button>
            <Button type="submit" loading={saving}>Simpan</Button>
          </div>
        </form>
      </Modal>

      <Modal open={catModal} onClose={() => setCatModal(false)} title="Tambah Kategori Izin" maxWidth="max-w-md">
        <form onSubmit={handleSaveCat} className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div>
              <FieldLabel required>Kode</FieldLabel>
              <Input placeholder="IZD" value={cForm.code} onChange={(e) => setCForm((f) => ({ ...f, code: e.target.value }))} required />
            </div>
            <div className="col-span-2">
              <FieldLabel required>Nama Kategori</FieldLabel>
              <Input value={cForm.name} onChange={(e) => setCForm((f) => ({ ...f, name: e.target.value }))} required />
            </div>
          </div>
          <div>
            <FieldLabel>Deskripsi</FieldLabel>
            <Input value={cForm.description} onChange={(e) => setCForm((f) => ({ ...f, description: e.target.value }))} />
          </div>
          <div>
            <FieldLabel required>Durasi Maksimal (Jam)</FieldLabel>
            <Input type="number" min={1} max={2160} value={cForm.maxDurationHours} onChange={(e) => setCForm((f) => ({ ...f, maxDurationHours: Number(e.target.value) }))} required />
          </div>
          <div className="space-y-2 text-sm text-[#30343B]">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={cForm.requiresParentApproval} onChange={(e) => setCForm((f) => ({ ...f, requiresParentApproval: e.target.checked }))} />
              Wajib konfirmasi orang tua
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={cForm.requiresMudirApproval} onChange={(e) => setCForm((f) => ({ ...f, requiresMudirApproval: e.target.checked }))} />
              Wajib persetujuan Kepala Asrama / Mudir
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={cForm.requiresEscort} onChange={(e) => setCForm((f) => ({ ...f, requiresEscort: e.target.checked }))} />
              Wajib pendamping / penjemput
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={cForm.requiresDocument} onChange={(e) => setCForm((f) => ({ ...f, requiresDocument: e.target.checked }))} />
              Wajib / dianjurkan dokumen pendukung
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setCatModal(false)}>Batal</Button>
            <Button type="submit" loading={saving}>Simpan Kategori</Button>
          </div>
        </form>
      </Modal>

      <Modal open={acctModal} onClose={() => setAcctModal(false)} title="Buat Akun Pengguna Baru" maxWidth="max-w-md">
        <form onSubmit={handleCreateAccount} className="space-y-4">
          <div>
            <FieldLabel required>Nama Lengkap</FieldLabel>
            <Input value={aForm.displayName} onChange={(e) => setAForm((f) => ({ ...f, displayName: e.target.value }))} required />
          </div>
          <div>
            <FieldLabel required>Alamat Email</FieldLabel>
            <Input type="email" value={aForm.email} onChange={(e) => setAForm((f) => ({ ...f, email: e.target.value }))} required />
          </div>
          <div>
            <FieldLabel required>Password Sementara</FieldLabel>
            <Input type="password" placeholder="Min. 8 karakter" value={aForm.password} onChange={(e) => setAForm((f) => ({ ...f, password: e.target.value }))} required />
          </div>
          <div>
            <FieldLabel required>Hak Akses (Role)</FieldLabel>
            <Select value={aForm.role} onChange={(e) => setAForm((f) => ({ ...f, role: e.target.value as UserRole }))}>
              {(Object.keys(ROLE_LABELS) as UserRole[]).map((rk) => (
                <option key={rk} value={rk}>{ROLE_LABELS[rk]}</option>
              ))}
            </Select>
          </div>
          <div>
            <FieldLabel>No. WhatsApp</FieldLabel>
            <Input value={aForm.phone} onChange={(e) => setAForm((f) => ({ ...f, phone: e.target.value }))} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setAcctModal(false)}>Batal</Button>
            <Button type="submit" loading={saving}>Buat Akun</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

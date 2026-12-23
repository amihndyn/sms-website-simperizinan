import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { FileUp, Trash2, Send, Save } from 'lucide-react';
import type { LeaveCategory, Student, UserProfile, UserRole } from '../../lib/types';
import { leaveRequestFormSchema } from '../../lib/validation';
import { createLeaveRequest, uploadPermissionAttachment } from '../../services/sipesanService';
import { getFriendlyErrorMessage } from '../../lib/firebase';
import { useToast } from '../../context/ToastContext';
import { Button, Card, EmptyState, FieldLabel, Input, PageHeader, Select, Textarea } from '../ui/Primitives';

function defaultDateOffset(hoursOffset: number) {
  const d = new Date(Date.now() + hoursOffset * 3600000);
  const dateStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(d);
  const timeStr = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
  return { dateStr, timeStr };
}

export function SubmitLeavePage({
  profile,
  role,
  students,
  categories,
  onCreated,
}: {
  profile: UserProfile;
  role: UserRole;
  students: Student[];
  categories: LeaveCategory[];
  onCreated: () => Promise<void>;
}) {
  const { showToast } = useToast();
  const activeStudents = useMemo(() => students.filter((s) => s.status !== 'arsip'), [students]);
  const activeCategories = useMemo(() => categories.filter((c) => c.isActive), [categories]);

  const startDef = useMemo(() => defaultDateOffset(1), []);
  const endDef = useMemo(() => defaultDateOffset(6), []);

  const [studentId, setStudentId] = useState(activeStudents[0]?.id || '');
  const [categoryId, setCategoryId] = useState(activeCategories[0]?.id || '');
  const [reason, setReason] = useState('');
  const [destination, setDestination] = useState('');
  const [destinationAddress, setDestinationAddress] = useState('');
  const [medicalComplaint, setMedicalComplaint] = useState('');
  const [healthFacility, setHealthFacility] = useState('');
  const [exitDate, setExitDate] = useState(startDef.dateStr);
  const [exitTime, setExitTime] = useState(startDef.timeStr);
  const [returnDate, setReturnDate] = useState(endDef.dateStr);
  const [returnTime, setReturnTime] = useState(endDef.timeStr);
  const [escortName, setEscortName] = useState('');
  const [escortRelation, setEscortRelation] = useState('');
  const [escortPhone, setEscortPhone] = useState('');
  const [notes, setNotes] = useState('');

  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedStudent = activeStudents.find((s) => s.id === studentId) || activeStudents[0];
  const selectedCategory = activeCategories.find((c) => c.id === categoryId) || activeCategories[0];
  const isMedical = selectedCategory?.code?.toUpperCase() === 'IZB' || selectedCategory?.name?.toLowerCase().includes('berobat');

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(f.type)) {
      setError('Lampiran harus berformat PDF, JPG, PNG, atau WEBP.');
      return;
    }
    if (f.size > 5 * 1024 * 1024) {
      setError('Ukuran dokumen pendukung maksimal 5 MB.');
      return;
    }
    setError(null);
    setFile(f);
    if (f.type.startsWith('image/')) {
      setPreviewUrl(URL.createObjectURL(f));
    } else {
      setPreviewUrl(null);
    }
  }

  function clearFile() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setPreviewUrl(null);
  }

  async function submitForm(asDraft: boolean, e?: FormEvent) {
    if (e) e.preventDefault();
    setError(null);
    if (!selectedStudent) {
      setError('Data santri tidak tersedia. Hubungi administrator.');
      return;
    }
    if (!selectedCategory) {
      setError('Kategori izin belum dikonfigurasi oleh admin.');
      return;
    }

    const parsed = leaveRequestFormSchema.safeParse({
      studentId: selectedStudent.id,
      categoryId: selectedCategory.id,
      reason,
      destination,
      destinationAddress,
      medicalComplaint,
      healthFacility,
      exitDate,
      exitTime,
      returnDate,
      returnTime,
      escortName,
      escortRelation,
      escortPhone,
      notes,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Periksa kembali kelengkapan formulir.');
      return;
    }

    if (!asDraft && selectedCategory.requiresEscort && escortName.trim().length < 2) {
      setError('Kategori izin ini mewajibkan pengisian nama pendamping atau penjemput.');
      return;
    }

    const plannedExitIso = new Date(`${exitDate}T${exitTime}:00+07:00`).toISOString();
    const plannedReturnIso = new Date(`${returnDate}T${returnTime}:00+07:00`).toISOString();
    const durationHours = (new Date(plannedReturnIso).getTime() - new Date(plannedExitIso).getTime()) / 3600000;
    if (durationHours > selectedCategory.maxDurationHours) {
      setError(`Durasi melebihi batas maksimal kategori (${selectedCategory.maxDurationHours} jam).`);
      return;
    }

    setSubmitting(true);
    try {
      let attachmentName: string | undefined;
      let attachmentUrl: string | undefined;
      if (file) {
        const uploaded = await uploadPermissionAttachment(selectedStudent.id, file);
        attachmentName = uploaded.name;
        attachmentUrl = uploaded.url;
      }

      const res = await createLeaveRequest(
        { uid: profile.uid, displayName: profile.displayName, role },
        selectedStudent,
        selectedCategory,
        {
          reason: parsed.data.reason,
          destination: parsed.data.destination,
          destinationAddress: parsed.data.destinationAddress,
          medicalComplaint: parsed.data.medicalComplaint,
          healthFacility: parsed.data.healthFacility,
          plannedExitAt: plannedExitIso,
          plannedReturnAt: plannedReturnIso,
          escortName: parsed.data.escortName,
          escortRelation: parsed.data.escortRelation,
          escortPhone: parsed.data.escortPhone,
          notes: parsed.data.notes,
          attachmentName,
          attachmentUrl,
          asDraft,
        },
      );

      showToast(
        asDraft
          ? `Draft izin ${res.permissionNumber} tersimpan.`
          : `Pengajuan izin ${res.permissionNumber} berhasil dikirim.`,
      );
      await onCreated();
    } catch (err) {
      setError(getFriendlyErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  if (activeStudents.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={<FileUp className="h-5 w-5" />}
          title="Data Santri Belum Tersedia"
          description="Akun ini belum terhubung ke data santri aktif. Hubungi Super Admin untuk melengkapi master data santri."
        />
      </Card>
    );
  }

  if (activeCategories.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={<FileUp className="h-5 w-5" />}
          title="Kategori Izin Belum Dikonfigurasi"
          description="Administrator perlu menambahkan kategori izin terlebih dahulu melalui menu Pengaturan atau Master Data."
        />
      </Card>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Ajukan Izin Santri"
        description="Lengkapi data permohonan dengan benar. Identitas santri diambil otomatis dari database pesantren."
      />

      {/* Auto-filled Student Identity */}
      <Card className="p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#EFEAE0] pb-4 mb-4">
          <h2 className="text-sm font-semibold text-[#243B64]">A. Identitas Santri (Otomatis)</h2>
          {activeStudents.length > 1 && (
            <div className="w-full sm:w-64">
              <Select value={selectedStudent?.id || ''} onChange={(e) => setStudentId(e.target.value)}>
                {activeStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.nis})
                  </option>
                ))}
              </Select>
            </div>
          )}
        </div>
        {selectedStudent && (
          <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 text-sm">
            <div>
              <p className="text-[11px] text-[#5C6370]">Nama Lengkap</p>
              <p className="font-medium text-[#30343B]">{selectedStudent.fullName}</p>
            </div>
            <div>
              <p className="text-[11px] text-[#5C6370]">NIS</p>
              <p className="font-mono text-xs font-medium text-[#30343B] tabular-nums">{selectedStudent.nis}</p>
            </div>
            <div>
              <p className="text-[11px] text-[#5C6370]">Kelas / Jenjang</p>
              <p className="font-medium text-[#30343B]">{selectedStudent.gradeLevel}</p>
            </div>
            <div>
              <p className="text-[11px] text-[#5C6370]">Asrama & Kamar</p>
              <p className="font-medium text-[#30343B]">
                {selectedStudent.dormitoryName} · {selectedStudent.roomName}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#5C6370]">Musyrif / Pengurus</p>
              <p className="font-medium text-[#30343B]">{selectedStudent.assignedMusyrifName || '-'}</p>
            </div>
            <div>
              <p className="text-[11px] text-[#5C6370]">Orang Tua / Wali</p>
              <p className="font-medium text-[#30343B]">{selectedStudent.parentName || '-'}</p>
            </div>
          </div>
        )}
      </Card>

      {/* Main Form */}
      <form onSubmit={(e) => submitForm(false, e)} className="space-y-6">
        <Card className="p-5 sm:p-6 space-y-5">
          <h2 className="text-sm font-semibold text-[#243B64] border-b border-[#EFEAE0] pb-3">
            B. Informasi Permohonan Izin
          </h2>

          {error && (
            <div className="rounded-lg border border-[#E5B8B8] bg-[#FDF2F2] px-4 py-3 text-xs text-[#9B2C2C]">
              {error}
            </div>
          )}

          <div>
            <FieldLabel htmlFor="cat" required>Jenis Izin</FieldLabel>
            <Select id="cat" value={selectedCategory?.id || ''} onChange={(e) => setCategoryId(e.target.value)}>
              {activeCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} (Maks. {c.maxDurationHours} jam)
                </option>
              ))}
            </Select>
            {selectedCategory && (
              <p className="mt-1.5 text-xs text-[#5C6370]">
                Alur persetujuan: Pengurus
                {selectedCategory.requiresParentApproval ? ' → Orang Tua' : ''}
                {selectedCategory.requiresMudirApproval ? ' → Kepala Asrama' : ''}
                {' → Surat Izin Digital'}
                {selectedCategory.requiresDocument ? ' · Dianjurkan melampirkan dokumen.' : ''}
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="dest" required>Tujuan</FieldLabel>
              <Input
                id="dest"
                placeholder="Contoh: Rumah Orang Tua / RSUD"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                required
              />
            </div>
            <div>
              <FieldLabel htmlFor="destAddr">Alamat Tujuan</FieldLabel>
              <Input
                id="destAddr"
                placeholder="Alamat lengkap (opsional)"
                value={destinationAddress}
                onChange={(e) => setDestinationAddress(e.target.value)}
              />
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="reason" required>Alasan / Keperluan Izin</FieldLabel>
            <Textarea
              id="reason"
              rows={3}
              placeholder="Jelaskan keperluan izin secara jelas dan ringkas"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
            />
          </div>

          {isMedical && (
            <div className="grid gap-4 sm:grid-cols-2 rounded-lg border border-[#DFCBA4] bg-[#F7F1E3]/55 p-4">
              <div>
                <FieldLabel htmlFor="medComplaint">Keluhan yang Disampaikan</FieldLabel>
                <Input
                  id="medComplaint"
                  placeholder="Contoh: Demam sejak semalam"
                  value={medicalComplaint}
                  onChange={(e) => setMedicalComplaint(e.target.value)}
                />
              </div>
              <div>
                <FieldLabel htmlFor="medFacility">Fasilitas Kesehatan Tujuan</FieldLabel>
                <Input
                  id="medFacility"
                  placeholder="Nama klinik / puskesmas / RS"
                  value={healthFacility}
                  onChange={(e) => setHealthFacility(e.target.value)}
                />
              </div>
              <p className="sm:col-span-2 text-[11px] text-[#5C6370]">
                Catatan: Formulir ini bersifat administratif, bukan sarana diagnosis medis.
              </p>
            </div>
          )}

          <div className="grid gap-4 grid-cols-2 sm:grid-cols-4">
            <div>
              <FieldLabel htmlFor="exitDate" required>Tanggal Keluar</FieldLabel>
              <Input id="exitDate" type="date" value={exitDate} onChange={(e) => setExitDate(e.target.value)} required />
            </div>
            <div>
              <FieldLabel htmlFor="exitTime" required>Jam Keluar</FieldLabel>
              <Input id="exitTime" type="time" value={exitTime} onChange={(e) => setExitTime(e.target.value)} required />
            </div>
            <div>
              <FieldLabel htmlFor="returnDate" required>Tanggal Kembali</FieldLabel>
              <Input id="returnDate" type="date" value={returnDate} onChange={(e) => setReturnDate(e.target.value)} required />
            </div>
            <div>
              <FieldLabel htmlFor="returnTime" required>Jam Kembali</FieldLabel>
              <Input id="returnTime" type="time" value={returnTime} onChange={(e) => setReturnTime(e.target.value)} required />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <FieldLabel htmlFor="escName" required={selectedCategory?.requiresEscort}>
                Nama Pendamping / Penjemput
              </FieldLabel>
              <Input
                id="escName"
                placeholder="Nama lengkap penjemput"
                value={escortName}
                onChange={(e) => setEscortName(e.target.value)}
              />
            </div>
            <div>
              <FieldLabel htmlFor="escRel">Hubungan</FieldLabel>
              <Input
                id="escRel"
                placeholder="Ayah / Ibu / Kakak / Guru"
                value={escortRelation}
                onChange={(e) => setEscortRelation(e.target.value)}
              />
            </div>
            <div>
              <FieldLabel htmlFor="escPhone">No. WhatsApp Pendamping</FieldLabel>
              <Input
                id="escPhone"
                placeholder="08xxxxxxxxxx"
                value={escortPhone}
                onChange={(e) => setEscortPhone(e.target.value)}
              />
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="notes">Catatan Tambahan</FieldLabel>
            <Input
              id="notes"
              placeholder="Catatan khusus untuk pengurus atau petugas gerbang"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </Card>

        {/* Attachment */}
        <Card className="p-5 sm:p-6">
          <h2 className="text-sm font-semibold text-[#243B64] border-b border-[#EFEAE0] pb-3 mb-4">
            C. Dokumen Pendukung (Opsional / Sesuai Kategori)
          </h2>
          {!file ? (
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-[#C6A66B] bg-[#F5F0E6]/60 px-6 py-8 text-center hover:bg-[#F5F0E6] transition-colors">
              <FileUp className="h-6 w-6 text-[#243B64]" />
              <span className="mt-2 text-sm font-medium text-[#243B64]">Pilih Surat atau Bukti Pendukung</span>
              <span className="mt-1 text-xs text-[#5C6370]">PDF, JPG, PNG, atau WEBP (maksimal 5 MB)</span>
              <input type="file" accept=".pdf,image/jpeg,image/png,image/webp" onChange={handleFileChange} className="hidden" />
            </label>
          ) : (
            <div className="flex items-center justify-between gap-4 rounded-lg border border-[#EAE4D9] bg-[#FAF8F4] p-4">
              <div className="flex items-center gap-3 min-w-0">
                {previewUrl && (
                  <img src={previewUrl} alt="Preview lampiran" className="h-12 w-12 rounded-md object-cover border border-[#E5DFD3]" />
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[#30343B]">{file.name}</p>
                  <p className="text-xs text-[#5C6370] tabular-nums">{(file.size / 1024).toFixed(0)} KB</p>
                </div>
              </div>
              <Button type="button" variant="danger" size="sm" onClick={clearFile}>
                <Trash2 className="h-4 w-4" />
                Hapus
              </Button>
            </div>
          )}
        </Card>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
          <Button type="button" variant="secondary" loading={submitting} onClick={() => submitForm(true)}>
            <Save className="h-4 w-4" />
            Simpan Draft
          </Button>
          <Button type="submit" size="lg" loading={submitting}>
            <Send className="h-4 w-4" />
            Kirim Pengajuan Izin
          </Button>
        </div>
      </form>
    </div>
  );
}

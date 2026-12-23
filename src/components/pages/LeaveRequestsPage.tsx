import { useEffect, useMemo, useState } from 'react';
import { Check, FilePlus2, FileText, RotateCcw, Search, XCircle, Clock } from 'lucide-react';
import type {
  LeaveApproval,
  LeaveExtension,
  LeaveRequest,
  LeaveStatus,
  LeaveStatusHistory,
  UserProfile,
  UserRole,
} from '../../lib/types';
import {
  cancelLeaveRequest,
  listRequestDetails,
  processLeaveDecision,
  requestLeaveExtension,
  reviewLeaveExtension,
} from '../../services/sipesanService';
import { getFriendlyErrorMessage } from '../../lib/firebase';
import { formatDateTimeID, LEAVE_STATUS_META, ROLE_LABELS } from '../../lib/utils';
import { useToast } from '../../context/ToastContext';
import {
  Button,
  Card,
  EmptyState,
  FieldLabel,
  GateStatusBadge,
  Input,
  LeaveStatusBadge,
  Modal,
  PageHeader,
  Select,
  SkeletonRows,
  Textarea,
} from '../ui/Primitives';

const FILTER_TABS: { key: 'semua' | LeaveStatus; label: string }[] = [
  { key: 'semua', label: 'Semua' },
  { key: 'menunggu_pengurus', label: 'Menunggu Pengurus' },
  { key: 'menunggu_orang_tua', label: 'Menunggu Ortu' },
  { key: 'menunggu_kepala_asrama', label: 'Menunggu Mudir' },
  { key: 'disetujui', label: 'Disetujui' },
  { key: 'ditolak', label: 'Ditolak' },
];

export function LeaveRequestsPage({
  profile,
  role,
  requests,
  loading,
  selectedRequest,
  onSelectRequest,
  onRefresh,
  onOpenLetter,
  onGoSubmit,
}: {
  profile: UserProfile;
  role: UserRole;
  requests: LeaveRequest[];
  loading: boolean;
  selectedRequest: LeaveRequest | null;
  onSelectRequest: (req: LeaveRequest | null) => void;
  onRefresh: () => Promise<void>;
  onOpenLetter: (req: LeaveRequest, approvals?: LeaveApproval[]) => void;
  onGoSubmit: () => void;
}) {
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'semua' | LeaveStatus>('semua');
  const [dormFilter, setDormFilter] = useState('semua');

  // Detail state
  const [approvals, setApprovals] = useState<LeaveApproval[]>([]);
  const [histories, setHistories] = useState<LeaveStatusHistory[]>([]);
  const [extensions, setExtensions] = useState<LeaveExtension[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [decisionNote, setDecisionNote] = useState('');
  const [acting, setActing] = useState(false);

  // Extension form state
  const [showExtForm, setShowExtForm] = useState(false);
  const [extDate, setExtDate] = useState('');
  const [extTime, setExtTime] = useState('');
  const [extReason, setExtReason] = useState('');

  const dormOptions = useMemo(
    () => Array.from(new Set(requests.map((r) => r.dormitoryName))).sort(),
    [requests],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((r) => {
      if (statusFilter !== 'semua' && r.status !== statusFilter) return false;
      if (dormFilter !== 'semua' && r.dormitoryName !== dormFilter) return false;
      if (!q) return true;
      return (
        r.permissionNumber.toLowerCase().includes(q) ||
        r.studentName.toLowerCase().includes(q) ||
        r.studentNis.toLowerCase().includes(q) ||
        r.destination.toLowerCase().includes(q) ||
        (r.escortName || '').toLowerCase().includes(q)
      );
    });
  }, [requests, search, statusFilter, dormFilter]);

  useEffect(() => {
    if (!selectedRequest) return;
    setDecisionNote('');
    setShowExtForm(false);
    setDetailLoading(true);
    listRequestDetails({ uid: profile.uid, displayName: profile.displayName, role }, selectedRequest.id)
      .then((res) => {
        setApprovals(res.approvals);
        setHistories(res.histories);
        setExtensions(res.extensions);
      })
      .catch(() => {
        setApprovals([]);
        setHistories([]);
        setExtensions([]);
      })
      .finally(() => setDetailLoading(false));
  }, [selectedRequest, profile.uid, profile.displayName, role]);

  const canDecide = useMemo(() => {
    if (!selectedRequest) return false;
    if (['disetujui', 'ditolak', 'dibatalkan'].includes(selectedRequest.status)) return false;
    if (role === 'super_admin') return true;
    if (role === 'pengurus') return selectedRequest.status === 'menunggu_pengurus';
    if (role === 'orang_tua') return selectedRequest.status === 'menunggu_orang_tua';
    if (role === 'kepala_asrama') return ['menunggu_pengurus', 'menunggu_kepala_asrama'].includes(selectedRequest.status);
    return false;
  }, [selectedRequest, role]);

  const canCancel =
    selectedRequest &&
    role === 'santri' &&
    ['draft', 'perlu_revisi', 'menunggu_pengurus'].includes(selectedRequest.status);

  const canExtend =
    selectedRequest &&
    selectedRequest.status === 'disetujui' &&
    ['sedang_keluar', 'terlambat_kembali'].includes(selectedRequest.gateStatus) &&
    ['santri', 'orang_tua', 'pengurus', 'super_admin'].includes(role);

  async function handleDecision(decision: 'setuju' | 'tolak' | 'revisi') {
    if (!selectedRequest) return;
    if (decision === 'tolak' && decisionNote.trim().length < 3) {
      showToast('Wajib memasukkan alasan penolakan.', 'error');
      return;
    }
    setActing(true);
    try {
      const next = await processLeaveDecision(
        { uid: profile.uid, displayName: profile.displayName, role },
        selectedRequest,
        decision,
        decisionNote,
      );
      showToast(`Status izin diperbarui menjadi ${LEAVE_STATUS_META[next].label}.`);
      await onRefresh();
      onSelectRequest(null);
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setActing(false);
    }
  }

  async function handleCancel() {
    if (!selectedRequest) return;
    setActing(true);
    try {
      await cancelLeaveRequest(
        { uid: profile.uid, displayName: profile.displayName, role },
        selectedRequest,
        decisionNote,
      );
      showToast('Pengajuan izin dibatalkan.', 'gold');
      await onRefresh();
      onSelectRequest(null);
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setActing(false);
    }
  }

  async function handleRequestExtension() {
    if (!selectedRequest || !extDate || !extTime || extReason.trim().length < 4) {
      showToast('Lengkapi tanggal, jam kembali baru, dan alasan perpanjangan.', 'error');
      return;
    }
    const newIso = new Date(`${extDate}T${extTime}:00+07:00`).toISOString();
    setActing(true);
    try {
      await requestLeaveExtension(
        { uid: profile.uid, displayName: profile.displayName, role },
        selectedRequest,
        newIso,
        extReason.trim(),
      );
      showToast('Pengajuan perpanjangan izin dikirim.');
      setShowExtForm(false);
      await onRefresh();
      onSelectRequest(null);
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setActing(false);
    }
  }

  async function handleReviewExt(ext: LeaveExtension, approved: boolean) {
    setActing(true);
    try {
      await reviewLeaveExtension(
        { uid: profile.uid, displayName: profile.displayName, role },
        ext,
        approved,
        decisionNote,
      );
      showToast(approved ? 'Perpanjangan izin disetujui.' : 'Perpanjangan izin ditolak.', approved ? 'info' : 'gold');
      await onRefresh();
      onSelectRequest(null);
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setActing(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Data & Persetujuan Perizinan"
        description="Telusuri seluruh pengajuan izin, riwayat persetujuan berlapis, perpanjangan, dan surat izin digital."
        actions={
          ['santri', 'orang_tua', 'pengurus', 'super_admin'].includes(role) && (
            <Button onClick={onGoSubmit}>
              <FilePlus2 className="h-4 w-4" />
              Ajukan Izin
            </Button>
          )
        }
      />

      {/* Filter Toolbar */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8E95A2]" />
            <Input
              placeholder="Cari nomor izin, nama santri, NIS, tujuan, pendamping..."
              className="pl-10"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {dormOptions.length > 0 && (
            <div className="w-full md:w-52">
              <Select value={dormFilter} onChange={(e) => setDormFilter(e.target.value)}>
                <option value="semua">Semua Asrama</option>
                {dormOptions.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </Select>
            </div>
          )}
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                statusFilter === tab.key
                  ? 'bg-[#243B64] text-white'
                  : 'bg-[#F2F3F5] text-[#5C6370] hover:bg-[#EAE2D3] hover:text-[#30343B]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </Card>

      {/* Requests Table */}
      <Card>
        {loading ? (
          <SkeletonRows rows={6} cols={6} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-5 w-5" />}
            title="Tidak Ada Pengajuan Ditemukan"
            description="Sesuaikan filter pencarian atau buat pengajuan izin baru."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead>
                <tr className="border-b border-[#EFEAE0] bg-[#FAF8F4] text-xs font-medium text-[#5C6370]">
                  <th className="px-5 py-3">Nomor Izin / Santri</th>
                  <th className="px-4 py-3">Asrama</th>
                  <th className="px-4 py-3">Jenis & Tujuan</th>
                  <th className="px-4 py-3">Jadwal Keluar / Kembali</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEAE0]">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-[#FAF8F4] transition-colors">
                    <td className="px-5 py-3.5">
                      <p className="font-mono text-[11px] text-[#5C6370] tabular-nums">{r.permissionNumber}</p>
                      <p className="font-medium text-[#30343B]">{r.studentName}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#5C6370]">
                      {r.dormitoryName}
                      <span className="block">{r.roomName || '-'}</span>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="text-[#30343B]">{r.categoryName}</p>
                      <p className="text-xs text-[#5C6370] max-w-[180px] truncate">{r.destination}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#5C6370] tabular-nums whitespace-nowrap">
                      <p>Keluar: {formatDateTimeID(r.plannedExitAt)}</p>
                      <p>Kembali: {formatDateTimeID(r.plannedReturnAt)}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-col items-start gap-1">
                        <LeaveStatusBadge status={r.status} />
                        {r.status === 'disetujui' && <GateStatusBadge status={r.gateStatus} />}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        {r.status === 'disetujui' && (
                          <Button variant="gold" size="sm" onClick={() => onOpenLetter(r)}>
                            Surat QR
                          </Button>
                        )}
                        <Button variant="secondary" size="sm" onClick={() => onSelectRequest(r)}>
                          Detail
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Detail & Approval Modal */}
      <Modal
        open={Boolean(selectedRequest)}
        onClose={() => onSelectRequest(null)}
        title={selectedRequest ? `Detail Izin ${selectedRequest.permissionNumber}` : ''}
        subtitle={selectedRequest ? `${selectedRequest.studentName} · ${selectedRequest.dormitoryName}` : undefined}
        maxWidth="max-w-2xl"
      >
        {selectedRequest && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <LeaveStatusBadge status={selectedRequest.status} />
              <GateStatusBadge status={selectedRequest.gateStatus} />
              {selectedRequest.status === 'disetujui' && (
                <Button variant="gold" size="sm" className="ml-auto" onClick={() => onOpenLetter(selectedRequest, approvals)}>
                  <FileText className="h-4 w-4" />
                  Buka Surat Izin Digital
                </Button>
              )}
            </div>

            {selectedRequest.rejectionReason && (
              <div className="rounded-lg border border-[#E5B8B8] bg-[#FDF2F2] px-4 py-3 text-xs text-[#9B2C2C]">
                <span className="font-semibold">Alasan Penolakan:</span> {selectedRequest.rejectionReason}
              </div>
            )}

            <dl className="grid gap-3 grid-cols-1 sm:grid-cols-2 rounded-lg border border-[#EAE4D9] bg-[#FAF8F4] p-4 text-sm">
              <div>
                <dt className="text-[11px] text-[#5C6370]">NIS / Kelas</dt>
                <dd className="font-medium tabular-nums">{selectedRequest.studentNis} · {selectedRequest.studentGrade || '-'}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#5C6370]">Jenis Izin</dt>
                <dd className="font-medium">{selectedRequest.categoryName}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#5C6370]">Tujuan</dt>
                <dd className="font-medium">{selectedRequest.destination}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#5C6370]">Pendamping / Penjemput</dt>
                <dd className="font-medium">{selectedRequest.escortName || '-'} {selectedRequest.escortRelation ? `(${selectedRequest.escortRelation})` : ''}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#5C6370]">Rencana Keluar</dt>
                <dd className="text-xs font-medium tabular-nums">{formatDateTimeID(selectedRequest.plannedExitAt)}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#5C6370]">Batas Kembali</dt>
                <dd className="text-xs font-medium tabular-nums">
                  {formatDateTimeID(selectedRequest.plannedReturnAt)}
                  {selectedRequest.originalReturnAt !== selectedRequest.plannedReturnAt && (
                    <span className="block text-[11px] text-[#9B7E45]">
                      Jadwal awal: {formatDateTimeID(selectedRequest.originalReturnAt)}
                    </span>
                  )}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-[11px] text-[#5C6370]">Alasan</dt>
                <dd className="text-[#30343B]">{selectedRequest.reason}</dd>
              </div>
              {selectedRequest.attachmentUrl && (
                <div className="sm:col-span-2">
                  <dt className="text-[11px] text-[#5C6370]">Dokumen Pendukung</dt>
                  <dd>
                    <a
                      href={selectedRequest.attachmentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-medium text-[#243B64] underline"
                    >
                      {selectedRequest.attachmentName || 'Unduh Lampiran'}
                    </a>
                  </dd>
                </div>
              )}
            </dl>

            {/* Approval Action Controls */}
            {(canDecide || canCancel) && (
              <div className="rounded-lg border border-[#D8D2C6] p-4 space-y-3">
                <FieldLabel htmlFor="dec-note">
                  {canDecide ? 'Catatan / Alasan Keputusan (wajib jika menolak)' : 'Catatan Pembatalan'}
                </FieldLabel>
                <Textarea
                  id="dec-note"
                  rows={2}
                  placeholder="Tulis catatan pemeriksaan atau alasan penolakan..."
                  value={decisionNote}
                  onChange={(e) => setDecisionNote(e.target.value)}
                />
                <div className="flex flex-wrap justify-end gap-2">
                  {canCancel && (
                    <Button variant="danger" size="sm" loading={acting} onClick={handleCancel}>
                      Batalkan Pengajuan
                    </Button>
                  )}
                  {canDecide && (
                    <>
                      <Button variant="danger" size="sm" loading={acting} onClick={() => handleDecision('tolak')}>
                        <XCircle className="h-4 w-4" />
                        Tolak
                      </Button>
                      {role !== 'orang_tua' && (
                        <Button variant="secondary" size="sm" loading={acting} onClick={() => handleDecision('revisi')}>
                          <RotateCcw className="h-4 w-4" />
                          Perlu Revisi
                        </Button>
                      )}
                      <Button size="sm" loading={acting} onClick={() => handleDecision('setuju')}>
                        <Check className="h-4 w-4" />
                        Setujui / Teruskan
                      </Button>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Extension Request Section */}
            {canExtend && (
              <div className="rounded-lg border border-[#DFCBA4] bg-[#F7F1E3]/45 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-[#243B64]">Perpanjangan Waktu Kembali</p>
                  <Button variant="secondary" size="sm" onClick={() => setShowExtForm((v) => !v)}>
                    <Clock className="h-3.5 w-3.5" />
                    {showExtForm ? 'Tutup Form' : 'Ajukan Perpanjangan'}
                  </Button>
                </div>
                {showExtForm && (
                  <div className="space-y-3 pt-2">
                    <div className="grid gap-3 grid-cols-2">
                      <div>
                        <FieldLabel>Tanggal Baru</FieldLabel>
                        <Input type="date" value={extDate} onChange={(e) => setExtDate(e.target.value)} />
                      </div>
                      <div>
                        <FieldLabel>Jam Baru</FieldLabel>
                        <Input type="time" value={extTime} onChange={(e) => setExtTime(e.target.value)} />
                      </div>
                    </div>
                    <div>
                      <FieldLabel>Alasan Perpanjangan</FieldLabel>
                      <Input placeholder="Contoh: Kendala transportasi" value={extReason} onChange={(e) => setExtReason(e.target.value)} />
                    </div>
                    <Button size="sm" loading={acting} onClick={handleRequestExtension}>
                      Kirim Permohonan Perpanjangan
                    </Button>
                  </div>
                )}
              </div>
            )}

            {/* Existing extensions */}
            {extensions.length > 0 && (
              <div>
                <h3 className="mb-2 text-xs font-semibold text-[#243B64]">Riwayat Perpanjangan</h3>
                <div className="space-y-2">
                  {extensions.map((ext) => (
                    <div key={ext.id} className="rounded-lg border border-[#EAE4D9] p-3 text-xs space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-[#30343B]">
                          Usulan baru: {formatDateTimeID(ext.requestedReturnAt)}
                        </span>
                        <span className="rounded bg-[#F2F3F5] px-2 py-0.5 font-medium text-[#243B64]">
                          {ext.status}
                        </span>
                      </div>
                      <p className="text-[#5C6370]">{ext.reason}</p>
                      {ext.status === 'menunggu' && ['super_admin', 'kepala_asrama', 'pengurus'].includes(role) && (
                        <div className="flex gap-2 pt-1">
                          <Button size="sm" loading={acting} onClick={() => handleReviewExt(ext, true)}>Setujui</Button>
                          <Button variant="danger" size="sm" loading={acting} onClick={() => handleReviewExt(ext, false)}>Tolak</Button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Timeline */}
            <div>
              <h3 className="mb-3 text-xs font-semibold text-[#243B64]">Timeline Status Perizinan</h3>
              {detailLoading ? (
                <p className="text-xs text-[#5C6370]">Memuat riwayat...</p>
              ) : histories.length === 0 ? (
                <p className="text-xs text-[#5C6370]">Belum ada catatan perubahan status.</p>
              ) : (
                <ol className="space-y-3 border-l border-[#D8D2C6] pl-4">
                  {histories.map((h) => (
                    <li key={h.id} className="relative text-xs">
                      <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-[#243B64]" />
                      <p className="font-medium text-[#30343B]">
                        {LEAVE_STATUS_META[h.toStatus as LeaveStatus]?.label || h.toStatus}
                      </p>
                      <p className="text-[#5C6370]">
                        {h.actorName} ({ROLE_LABELS[h.actorRole as keyof typeof ROLE_LABELS] || h.actorRole}) · {formatDateTimeID(h.createdAt)}
                      </p>
                      {h.note && <p className="mt-0.5 text-[#5C6370]">{h.note}</p>}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

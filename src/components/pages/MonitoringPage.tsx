import { useMemo, useState } from 'react';
import { AlertTriangle, Clock, Radar } from 'lucide-react';
import type { GateStatus, LeaveRequest, UserProfile, UserRole } from '../../lib/types';
import { markOverdueOrFollowUp } from '../../services/sipesanService';
import { getFriendlyErrorMessage } from '../../lib/firebase';
import { computeMinutesLate, formatDateTimeID, formatDurationMinutes, isApproachingReturn } from '../../lib/utils';
import { useToast } from '../../context/ToastContext';
import {
  Button,
  Card,
  EmptyState,
  GateStatusBadge,
  Input,
  Modal,
  PageHeader,
  Textarea,
} from '../ui/Primitives';

export function MonitoringPage({
  profile,
  role,
  requests,
  onRefresh,
}: {
  profile: UserProfile;
  role: UserRole;
  requests: LeaveRequest[];
  onRefresh: () => Promise<void>;
}) {
  const { showToast } = useToast();
  const [filter, setFilter] = useState<'semua' | GateStatus>('semua');
  const [search, setSearch] = useState('');
  const [target, setTarget] = useState<LeaveRequest | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const approvedRequests = useMemo(
    () => requests.filter((r) => r.status === 'disetujui'),
    [requests],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return approvedRequests.filter((r) => {
      if (filter !== 'semua' && r.gateStatus !== filter) return false;
      if (!q) return true;
      return (
        r.studentName.toLowerCase().includes(q) ||
        r.studentNis.toLowerCase().includes(q) ||
        r.dormitoryName.toLowerCase().includes(q) ||
        r.destination.toLowerCase().includes(q)
      );
    });
  }, [approvedRequests, filter, search]);

  const counts = useMemo(() => {
    let outside = 0;
    let approaching = 0;
    let overdue = 0;
    let returned = 0;
    for (const r of approvedRequests) {
      if (r.gateStatus === 'sudah_kembali') returned += 1;
      if (['sedang_keluar', 'terlambat_kembali', 'perlu_tindak_lanjut'].includes(r.gateStatus)) {
        outside += 1;
        if (computeMinutesLate(r.plannedReturnAt) > 0 || r.gateStatus === 'terlambat_kembali') overdue += 1;
        else if (isApproachingReturn(r.plannedReturnAt, 3)) approaching += 1;
      }
    }
    return { outside, approaching, overdue, returned };
  }, [approvedRequests]);

  async function submitFollowUp(status: 'terlambat_kembali' | 'perlu_tindak_lanjut') {
    if (!target) return;
    setBusy(true);
    try {
      await markOverdueOrFollowUp({ uid: profile.uid, displayName: profile.displayName, role }, target, status, note);
      showToast('Status keterlambatan dan catatan tindak lanjut diperbarui.');
      setTarget(null);
      setNote('');
      await onRefresh();
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Monitoring Santri Di Luar"
        description="Pemantauan keberangkatan, jadwal batas kembali (Asia/Jakarta), dan deteksi keterlambatan kembali."
      />

      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <p className="text-xs text-[#5C6370]">Sedang Di Luar</p>
          <p className="mt-1.5 font-[Montserrat] text-2xl font-semibold text-[#243B64] tabular-nums">{counts.outside}</p>
        </Card>
        <Card className="p-5 border-[#DFCBA4] bg-[#F7F1E3]/60">
          <p className="text-xs text-[#7F642F]">Segera Jatuh Tempo (&lt; 3 jam)</p>
          <p className="mt-1.5 font-[Montserrat] text-2xl font-semibold text-[#7F642F] tabular-nums">{counts.approaching}</p>
        </Card>
        <Card className={`p-5 ${counts.overdue > 0 ? 'border-[#E5B8B8] bg-[#FDF2F2]' : ''}`}>
          <p className={`text-xs ${counts.overdue > 0 ? 'text-[#9B2C2C]' : 'text-[#5C6370]'}`}>Terlambat Kembali</p>
          <p className={`mt-1.5 font-[Montserrat] text-2xl font-semibold tabular-nums ${counts.overdue > 0 ? 'text-[#9B2C2C]' : 'text-[#243B64]'}`}>
            {counts.overdue}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-[#5C6370]">Sudah Kembali</p>
          <p className="mt-1.5 font-[Montserrat] text-2xl font-semibold text-[#30343B] tabular-nums">{counts.returned}</p>
        </Card>
      </div>

      <Card className="p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <Input
          placeholder="Cari nama santri, NIS, asrama, atau tujuan..."
          className="max-w-md"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {(
            [
              ['semua', 'Semua'],
              ['belum_keluar', 'Belum Keluar'],
              ['sedang_keluar', 'Sedang Keluar'],
              ['terlambat_kembali', 'Terlambat'],
              ['perlu_tindak_lanjut', 'Tindak Lanjut'],
              ['sudah_kembali', 'Sudah Kembali'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilter(k)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                filter === k ? 'bg-[#243B64] text-white' : 'bg-[#F2F3F5] text-[#5C6370] hover:bg-[#EAE2D3]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </Card>

      <Card>
        {filtered.length === 0 ? (
          <EmptyState
            icon={<Radar className="h-5 w-5" />}
            title="Tidak Ada Data Monitoring"
            description="Belum ada izin disetujui yang sesuai dengan filter saat ini."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead>
                <tr className="border-b border-[#EFEAE0] bg-[#FAF8F4] text-xs font-medium text-[#5C6370]">
                  <th className="px-5 py-3">Santri</th>
                  <th className="px-4 py-3">Asrama / Kamar</th>
                  <th className="px-4 py-3">Tujuan</th>
                  <th className="px-4 py-3">Batas Kembali</th>
                  <th className="px-4 py-3">Indikator Waktu</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Tindak Lanjut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEAE0]">
                {filtered.map((r) => {
                  const isActiveOutside = ['sedang_keluar', 'terlambat_kembali', 'perlu_tindak_lanjut'].includes(r.gateStatus);
                  const lateMins = isActiveOutside ? computeMinutesLate(r.plannedReturnAt) : (r.lateMinutes || 0);
                  const approaching = isActiveOutside && lateMins === 0 && isApproachingReturn(r.plannedReturnAt, 3);
                  return (
                    <tr key={r.id} className="hover:bg-[#FAF8F4]">
                      <td className="px-5 py-3">
                        <p className="font-medium text-[#30343B]">{r.studentName}</p>
                        <p className="font-mono text-[11px] text-[#5C6370] tabular-nums">{r.studentNis}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#5C6370]">
                        {r.dormitoryName} · {r.roomName || '-'}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#30343B]">{r.destination}</td>
                      <td className="px-4 py-3 text-xs text-[#5C6370] tabular-nums whitespace-nowrap">
                        {formatDateTimeID(r.plannedReturnAt)}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {lateMins > 0 ? (
                          <span className="inline-flex items-center gap-1 font-medium text-[#9B2C2C]">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            Terlambat {formatDurationMinutes(lateMins)}
                          </span>
                        ) : approaching ? (
                          <span className="inline-flex items-center gap-1 font-medium text-[#9B7E45]">
                            <Clock className="h-3.5 w-3.5" />
                            Hampir Jatuh Tempo
                          </span>
                        ) : (
                          <span className="text-[#5C6370]">Normal</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <GateStatusBadge status={r.gateStatus} />
                      </td>
                      <td className="px-5 py-3 text-right">
                        {isActiveOutside && (
                          <Button variant="secondary" size="sm" onClick={() => { setTarget(r); setNote(r.notes || ''); }}>
                            Catat
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={Boolean(target)} onClose={() => setTarget(null)} title="Tindak Lanjut Keterlambatan" maxWidth="max-w-md">
        {target && (
          <div className="space-y-4">
            <p className="text-sm text-[#30343B]">
              Santri: <span className="font-semibold">{target.studentName}</span> ({target.permissionNumber})
            </p>
            <Textarea
              rows={3}
              placeholder="Catat hasil konfirmasi kepada santri atau orang tua..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" size="sm" loading={busy} onClick={() => submitFollowUp('terlambat_kembali')}>
                Tandai Terlambat
              </Button>
              <Button variant="danger" size="sm" loading={busy} onClick={() => submitFollowUp('perlu_tindak_lanjut')}>
                Perlu Tindak Lanjut
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

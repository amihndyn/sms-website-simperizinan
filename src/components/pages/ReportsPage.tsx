import { useEffect, useMemo, useState } from 'react';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import type { AuditLog, GateVerificationLog, LeaveRequest, SystemSetting, UserRole } from '../../lib/types';
import { listAuditLogs, listGateLogs } from '../../services/sipesanService';
import {
  exportLeaveRequestsToCsv,
  exportLeaveRequestsToExcel,
  exportLeaveRequestsToPdf,
} from '../../services/exportService';
import { formatDateTimeID, formatDurationMinutes } from '../../lib/utils';
import { Button, Card, GateStatusBadge, LeaveStatusBadge, PageHeader } from '../ui/Primitives';

type ReportTab = 'pengajuan' | 'asrama' | 'keterlambatan' | 'gerbang' | 'audit';

export function ReportsPage({
  role,
  requests,
  settings,
}: {
  role: UserRole;
  requests: LeaveRequest[];
  settings: SystemSetting | null;
}) {
  const [tab, setTab] = useState<ReportTab>('pengajuan');
  const [gateLogs, setGateLogs] = useState<GateVerificationLog[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  useEffect(() => {
    if (tab === 'gerbang') {
      listGateLogs().then(setGateLogs).catch(() => setGateLogs([]));
    } else if (tab === 'audit' && ['super_admin', 'kepala_asrama'].includes(role)) {
      listAuditLogs().then(setAuditLogs).catch(() => setAuditLogs([]));
    }
  }, [tab, role]);

  const byDormitory = useMemo(() => {
    const map = new Map<string, { name: string; total: number; keluar: number; kembali: number; telat: number }>();
    for (const r of requests) {
      const cur = map.get(r.dormitoryName) || { name: r.dormitoryName, total: 0, keluar: 0, kembali: 0, telat: 0 };
      cur.total += 1;
      if (r.gateStatus === 'sedang_keluar') cur.keluar += 1;
      if (r.gateStatus === 'sudah_kembali') cur.kembali += 1;
      if (r.gateStatus === 'terlambat_kembali' || (r.lateMinutes || 0) > 0) cur.telat += 1;
      map.set(r.dormitoryName, cur);
    }
    return Array.from(map.values());
  }, [requests]);

  const lateList = useMemo(
    () => requests.filter((r) => r.gateStatus === 'terlambat_kembali' || (r.lateMinutes || 0) > 0),
    [requests],
  );

  const tabs: { key: ReportTab; label: string }[] = [
    { key: 'pengajuan', label: 'Pengajuan & Status' },
    { key: 'asrama', label: 'Rekap Per Asrama' },
    { key: 'keterlambatan', label: `Keterlambatan (${lateList.length})` },
    { key: 'gerbang', label: 'Log Verifikasi Gerbang' },
    ...(['super_admin', 'kepala_asrama'].includes(role)
      ? [{ key: 'audit' as ReportTab, label: 'Audit Log Sistem' }]
      : []),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Laporan & Ekspor Data"
        description="Laporan otomatis berdasarkan seluruh transaksi aktual Cloud Firestore."
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => exportLeaveRequestsToCsv(requests)}
            >
              <Download className="h-4 w-4" />
              CSV
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => exportLeaveRequestsToExcel(requests)}
            >
              <FileSpreadsheet className="h-4 w-4" />
              Excel
            </Button>
            <Button
              size="sm"
              onClick={() =>
                exportLeaveRequestsToPdf(
                  requests,
                  'Laporan Perizinan Santri',
                  settings?.pesantrenName || 'SIPESAN',
                )
              }
            >
              <FileText className="h-4 w-4" />
              Unduh PDF
            </Button>
          </>
        }
      />

      <div className="flex gap-1.5 overflow-x-auto border-b border-[#E5DFD3] pb-3">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`rounded-lg px-4 py-2 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              tab === t.key ? 'bg-[#243B64] text-white' : 'bg-white border border-[#E5DFD3] text-[#5C6370]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'pengajuan' && (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead>
              <tr className="border-b border-[#EFEAE0] bg-[#FAF8F4] text-xs font-medium text-[#5C6370]">
                <th className="px-5 py-3">No. Izin</th>
                <th className="px-4 py-3">Santri</th>
                <th className="px-4 py-3">Asrama</th>
                <th className="px-4 py-3">Jenis</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Gerbang</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEAE0]">
              {requests.map((r) => (
                <tr key={r.id}>
                  <td className="px-5 py-3 font-mono text-xs tabular-nums">{r.permissionNumber}</td>
                  <td className="px-4 py-3 font-medium">{r.studentName}</td>
                  <td className="px-4 py-3 text-[#5C6370]">{r.dormitoryName}</td>
                  <td className="px-4 py-3 text-[#5C6370]">{r.categoryName}</td>
                  <td className="px-4 py-3"><LeaveStatusBadge status={r.status} /></td>
                  <td className="px-5 py-3 text-right"><GateStatusBadge status={r.gateStatus} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {tab === 'asrama' && (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead>
              <tr className="border-b border-[#EFEAE0] bg-[#FAF8F4] text-xs font-medium text-[#5C6370]">
                <th className="px-5 py-3">Asrama</th>
                <th className="px-4 py-3 text-right">Total Pengajuan</th>
                <th className="px-4 py-3 text-right">Sedang Keluar</th>
                <th className="px-4 py-3 text-right">Sudah Kembali</th>
                <th className="px-5 py-3 text-right">Terlambat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEAE0]">
              {byDormitory.map((row) => (
                <tr key={row.name}>
                  <td className="px-5 py-3 font-medium text-[#30343B]">{row.name}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{row.total}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{row.keluar}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{row.kembali}</td>
                  <td className="px-5 py-3 text-right tabular-nums font-medium text-[#9B2C2C]">{row.telat}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {tab === 'keterlambatan' && (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead>
              <tr className="border-b border-[#EFEAE0] bg-[#FAF8F4] text-xs font-medium text-[#5C6370]">
                <th className="px-5 py-3">Santri</th>
                <th className="px-4 py-3">No. Izin</th>
                <th className="px-4 py-3">Batas Kembali</th>
                <th className="px-4 py-3">Durasi Terlambat</th>
                <th className="px-5 py-3">Catatan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEAE0]">
              {lateList.map((r) => (
                <tr key={r.id}>
                  <td className="px-5 py-3 font-medium">{r.studentName}</td>
                  <td className="px-4 py-3 font-mono text-xs tabular-nums">{r.permissionNumber}</td>
                  <td className="px-4 py-3 text-xs tabular-nums">{formatDateTimeID(r.plannedReturnAt)}</td>
                  <td className="px-4 py-3 text-xs font-medium text-[#9B2C2C]">
                    {r.lateMinutes ? formatDurationMinutes(r.lateMinutes) : 'Belum kembali'}
                  </td>
                  <td className="px-5 py-3 text-xs text-[#5C6370]">{r.notes || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {tab === 'gerbang' && (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead>
              <tr className="border-b border-[#EFEAE0] bg-[#FAF8F4] text-xs font-medium text-[#5C6370]">
                <th className="px-5 py-3">Waktu</th>
                <th className="px-4 py-3">Aksi</th>
                <th className="px-4 py-3">Hasil</th>
                <th className="px-4 py-3">Petugas</th>
                <th className="px-5 py-3">Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEAE0]">
              {gateLogs.map((l) => (
                <tr key={l.id}>
                  <td className="px-5 py-3 text-xs tabular-nums">{formatDateTimeID(l.createdAt)}</td>
                  <td className="px-4 py-3 text-xs uppercase font-medium">{l.action}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded px-2 py-0.5 text-xs font-medium ${l.result === 'ditolak' ? 'bg-[#FDF2F2] text-[#9B2C2C]' : 'bg-[#EDF1F7] text-[#243B64]'}`}>
                      {l.result}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs">{l.officerName}</td>
                  <td className="px-5 py-3 text-xs text-[#5C6370]">{l.reason || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {tab === 'audit' && (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead>
              <tr className="border-b border-[#EFEAE0] bg-[#FAF8F4] text-xs font-medium text-[#5C6370]">
                <th className="px-5 py-3">Waktu</th>
                <th className="px-4 py-3">Aktor</th>
                <th className="px-4 py-3">Aksi</th>
                <th className="px-5 py-3">Ringkasan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEAE0]">
              {auditLogs.map((a) => (
                <tr key={a.id}>
                  <td className="px-5 py-3 text-xs tabular-nums whitespace-nowrap">{formatDateTimeID(a.createdAt)}</td>
                  <td className="px-4 py-3 text-xs font-medium">{a.actorName} ({a.actorRole})</td>
                  <td className="px-4 py-3 font-mono text-xs text-[#243B64]">{a.action}</td>
                  <td className="px-5 py-3 text-xs text-[#5C6370]">{a.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

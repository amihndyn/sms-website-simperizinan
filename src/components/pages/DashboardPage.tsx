import { useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { FilePlus2, QrCode, ArrowRight, AlertTriangle } from 'lucide-react';
import type { LeaveCategory, LeaveRequest, NavKey, Student, UserProfile, UserRole } from '../../lib/types';
import { computeMinutesLate, formatDateTimeID, toDate } from '../../lib/utils';
import { Button, Card, EmptyState, GateStatusBadge, LeaveStatusBadge, PageHeader } from '../ui/Primitives';

// STRICT ZERO-GREEN CHART PALETTE
const CHART_COLORS = ['#243B64', '#C6A66B', '#5C6370', '#355287', '#9B2C2C', '#9B7E45'];

export function DashboardPage({
  profile,
  role,
  students,
  requests,
  categories,
  onNavigate,
  onOpenRequest,
  onOpenLetter,
}: {
  profile: UserProfile;
  role: UserRole;
  students: Student[];
  requests: LeaveRequest[];
  categories: LeaveCategory[];
  onNavigate: (nav: NavKey) => void;
  onOpenRequest: (req: LeaveRequest) => void;
  onOpenLetter: (req: LeaveRequest) => void;
}) {
  const stats = useMemo(() => {
    const todayKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
    let todayCount = 0;
    let pending = 0;
    let approved = 0;
    let outside = 0;
    let returned = 0;
    let overdue = 0;
    let rejected = 0;

    for (const r of requests) {
      const created = toDate(r.createdAt);
      if (created) {
        const key = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(created);
        if (key === todayKey) todayCount += 1;
      }
      if (['menunggu_pengurus', 'menunggu_orang_tua', 'menunggu_kepala_asrama'].includes(r.status)) pending += 1;
      if (r.status === 'disetujui') approved += 1;
      if (r.status === 'ditolak') rejected += 1;
      if (['sedang_keluar', 'terlambat_kembali', 'perlu_tindak_lanjut'].includes(r.gateStatus)) {
        outside += 1;
        if (r.gateStatus === 'terlambat_kembali' || computeMinutesLate(r.plannedReturnAt) > 0) overdue += 1;
      }
      if (r.gateStatus === 'sudah_kembali') returned += 1;
    }

    return {
      totalStudents: students.filter((s) => s.status !== 'arsip').length,
      todayCount,
      pending,
      approved,
      outside,
      returned,
      overdue,
      rejected,
    };
  }, [requests, students]);

  const byDormitory = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of requests) {
      map.set(r.dormitoryName, (map.get(r.dormitoryName) || 0) + 1);
    }
    return Array.from(map.entries()).map(([name, jumlah]) => ({ name, jumlah }));
  }, [requests]);

  const byCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of requests) {
      map.set(r.categoryName, (map.get(r.categoryName) || 0) + 1);
    }
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [requests]);

  const dailyTrend = useMemo(() => {
    const map = new Map<string, { label: string; pengajuan: number; kembali: number }>();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const key = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(d);
      const label = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short' }).format(d);
      map.set(key, { label, pengajuan: 0, kembali: 0 });
    }
    for (const r of requests) {
      const c = toDate(r.createdAt);
      if (c) {
        const key = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(c);
        const slot = map.get(key);
        if (slot) slot.pengajuan += 1;
      }
      if (r.actualReturnAt) {
        const rd = toDate(r.actualReturnAt);
        if (rd) {
          const key = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(rd);
          const slot = map.get(key);
          if (slot) slot.kembali += 1;
        }
      }
    }
    return Array.from(map.values());
  }, [requests]);

  const pendingActionList = useMemo(() => {
    if (role === 'orang_tua') return requests.filter((r) => r.status === 'menunggu_orang_tua');
    if (role === 'pengurus') return requests.filter((r) => r.status === 'menunggu_pengurus');
    if (role === 'kepala_asrama') return requests.filter((r) => r.status === 'menunggu_kepala_asrama' || r.status === 'menunggu_pengurus');
    if (role === 'petugas_gerbang') return requests.filter((r) => r.status === 'disetujui' && r.gateStatus !== 'sudah_kembali');
    return requests.filter((r) => ['menunggu_pengurus', 'menunggu_orang_tua', 'menunggu_kepala_asrama'].includes(r.status));
  }, [requests, role]);

  // Simplified mobile-first portal for Santri & Orang Tua
  if (role === 'santri' || role === 'orang_tua') {
    const activeApproved = requests.find((r) => r.status === 'disetujui' && r.gateStatus !== 'sudah_kembali');
    return (
      <div className="space-y-6">
        <PageHeader
          title={`Assalamu'alaikum, ${profile.displayName}`}
          description={
            role === 'santri'
              ? 'Pantau status permohonan izin, akses QR Code surat izin, dan ajukan izin baru dengan mudah.'
              : 'Pantau profil anak, berikan konfirmasi izin, serta lihat jadwal keberangkatan dan kepulangan.'
          }
          actions={
            <Button onClick={() => onNavigate('ajukan_izin')}>
              <FilePlus2 className="h-4 w-4" />
              Ajukan Izin Baru
            </Button>
          }
        />

        {/* Profile Summary */}
        <div className="grid gap-4 md:grid-cols-3">
          <Card className="p-5 md:col-span-2">
            <h2 className="text-sm font-semibold text-[#243B64]">
              {role === 'santri' ? 'Identitas Santri' : 'Anak Terhubung'}
            </h2>
            {students.length === 0 ? (
              <p className="mt-2 text-sm text-[#5C6370]">
                Data santri belum terhubung ke akun ini. Silakan hubungi administrator pesantren.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-[#EFEAE0]">
                {students.map((s) => (
                  <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                    <div>
                      <p className="font-medium text-[#30343B]">{s.fullName}</p>
                      <p className="text-xs text-[#5C6370] tabular-nums">
                        NIS {s.nis} · {s.gradeLevel} · {s.dormitoryName} ({s.roomName})
                      </p>
                    </div>
                    <span className="rounded-md bg-[#F5F0E6] px-2.5 py-1 text-xs font-medium text-[#243B64]">
                      {s.status === 'di_luar' ? 'Sedang Di Luar' : 'Di Pesantren'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-5 bg-[#243B64] text-white border-[#243B64]">
            <p className="text-xs text-[#F5F0E6]/75">Izin Aktif</p>
            <p className="mt-1 font-[Montserrat] text-lg font-semibold">
              {activeApproved ? activeApproved.permissionNumber : 'Tidak Ada'}
            </p>
            <p className="mt-1 text-xs text-[#F5F0E6]/80">
              {activeApproved
                ? `Batas kembali: ${formatDateTimeID(activeApproved.plannedReturnAt)}`
                : 'Belum ada surat izin aktif saat ini.'}
            </p>
            {activeApproved && (
              <Button variant="gold" size="sm" className="mt-4 w-full" onClick={() => onOpenLetter(activeApproved)}>
                <QrCode className="h-4 w-4" />
                Tampilkan QR & Surat
              </Button>
            )}
          </Card>
        </div>

        {/* Pending confirmations for Parent */}
        {role === 'orang_tua' && pendingActionList.length > 0 && (
          <Card className="border-[#DFCBA4] bg-[#F7F1E3]/60 p-5">
            <h2 className="text-base font-semibold text-[#243B64]">Menunggu Konfirmasi Anda</h2>
            <p className="mt-0.5 text-xs text-[#5C6370]">
              Terdapat {pendingActionList.length} pengajuan izin anak yang membutuhkan persetujuan atau penolakan Anda.
            </p>
            <div className="mt-4 space-y-2.5">
              {pendingActionList.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-[#E5DFD3] bg-white px-4 py-3"
                >
                  <div>
                    <p className="text-sm font-medium text-[#30343B]">
                      {r.studentName} — {r.categoryName}
                    </p>
                    <p className="text-xs text-[#5C6370] tabular-nums">
                      Tujuan: {r.destination} · Keluar: {formatDateTimeID(r.plannedExitAt)}
                    </p>
                  </div>
                  <Button size="sm" onClick={() => onOpenRequest(r)}>
                    Tinjau & Konfirmasi
                  </Button>
                </div>
              ))}
            </div>
          </Card>
        )}

        {/* Recent history */}
        <Card>
          <div className="flex items-center justify-between border-b border-[#EFEAE0] px-5 py-4">
            <h2 className="text-sm font-semibold text-[#243B64]">Riwayat Perizinan Terbaru</h2>
            <button
              type="button"
              onClick={() => onNavigate('perizinan')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#243B64] hover:underline cursor-pointer"
            >
              Lihat Semua <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {requests.length === 0 ? (
            <EmptyState
              icon={<FilePlus2 className="h-5 w-5" />}
              title="Belum Ada Riwayat Izin"
              description="Pengajuan izin yang dikirim akan tampil beserta status persetujuan dan jadwal kembali."
              action={
                <Button size="sm" onClick={() => onNavigate('ajukan_izin')}>
                  Buat Pengajuan Pertama
                </Button>
              }
            />
          ) : (
            <div className="divide-y divide-[#EFEAE0]">
              {requests.slice(0, 6).map((r) => (
                <div
                  key={r.id}
                  onClick={() => onOpenRequest(r)}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-5 py-3.5 hover:bg-[#FAF8F4] cursor-pointer transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#30343B] truncate">
                      {r.categoryName} · {r.destination}
                    </p>
                    <p className="text-xs text-[#5C6370] font-mono tabular-nums">
                      {r.permissionNumber} · Kembali {formatDateTimeID(r.plannedReturnAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <LeaveStatusBadge status={r.status} />
                    {r.status === 'disetujui' && <GateStatusBadge status={r.gateStatus} />}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    );
  }

  // Administrative & Operational Dashboards
  const kpiItems =
    role === 'petugas_gerbang'
      ? [
          { label: 'Izin Siap Check-Out', value: requests.filter((r) => r.status === 'disetujui' && r.gateStatus === 'belum_keluar').length },
          { label: 'Santri Sedang Keluar', value: stats.outside },
          { label: 'Terlambat Kembali', value: stats.overdue, danger: stats.overdue > 0 },
          { label: 'Sudah Kembali', value: stats.returned },
        ]
      : [
          { label: 'Total Santri', value: stats.totalStudents },
          { label: 'Pengajuan Hari Ini', value: stats.todayCount },
          { label: 'Menunggu Persetujuan', value: stats.pending, accent: stats.pending > 0 },
          { label: 'Izin Disetujui', value: stats.approved },
          { label: 'Sedang Di Luar', value: stats.outside },
          { label: 'Sudah Kembali', value: stats.returned },
          { label: 'Terlambat Kembali', value: stats.overdue, danger: stats.overdue > 0 },
          { label: 'Pengajuan Ditolak', value: stats.rejected },
        ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard SIPESAN"
        description={`Ringkasan aktual perizinan santri dan aktivitas gerbang berdasarkan data Cloud Firestore (Asia/Jakarta).`}
        actions={
          <>
            {role === 'super_admin' && categories.length === 0 && (
              <Button variant="gold" size="sm" onClick={() => onNavigate('pengaturan')}>
                Setup Awal Kategori Izin
              </Button>
            )}
            {role === 'petugas_gerbang' || role === 'super_admin' ? (
              <Button onClick={() => onNavigate('gerbang')}>
                <QrCode className="h-4 w-4" />
                Scan QR Gerbang
              </Button>
            ) : (
              <Button onClick={() => onNavigate('perizinan')}>
                Tinjau Perizinan
              </Button>
            )}
          </>
        }
      />

      {/* Alert banner for overdue students */}
      {stats.overdue > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#E5B8B8] bg-[#FDF2F2] px-5 py-3.5">
          <div className="flex items-center gap-3 text-[#9B2C2C]">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <p className="text-sm font-medium">
              Perhatian: {stats.overdue} santri telah melewati batas waktu kembali dan memerlukan tindak lanjut.
            </p>
          </div>
          <Button variant="danger" size="sm" onClick={() => onNavigate('monitoring')}>
            Buka Monitoring
          </Button>
        </div>
      )}

      {/* KPI Grid */}
      <div className={`grid gap-4 grid-cols-2 ${role === 'petugas_gerbang' ? 'lg:grid-cols-4' : 'lg:grid-cols-4'}`}>
        {kpiItems.map((item) => (
          <Card
            key={item.label}
            className={`p-5 ${item.danger ? 'border-[#E5B8B8] bg-[#FDF2F2]' : item.accent ? 'border-[#DFCBA4] bg-[#F7F1E3]/65' : ''}`}
          >
            <p className="text-xs font-medium text-[#5C6370]">{item.label}</p>
            <p
              className={`mt-2 font-[Montserrat] text-2xl font-semibold tabular-nums ${
                item.danger ? 'text-[#9B2C2C]' : 'text-[#243B64]'
              }`}
            >
              {item.value}
            </p>
          </Card>
        ))}
      </div>

      {/* Charts Section for Admin/Mudir/Pengurus */}
      {role !== 'petugas_gerbang' && (
        <div className="grid gap-5 lg:grid-cols-12">
          <Card className="p-5 lg:col-span-7">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[#243B64]">Tren Pengajuan & Kepulangan (7 Hari)</h2>
                <p className="text-xs text-[#5C6370]">Perbandingan jumlah pengajuan masuk dan santri kembali.</p>
              </div>
            </div>
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dailyTrend} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EFEAE0" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#5C6370' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#5C6370' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E5DFD3',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="pengajuan"
                    name="Pengajuan"
                    stroke="#243B64"
                    fill="#243B64"
                    fillOpacity={0.14}
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="kembali"
                    name="Sudah Kembali"
                    stroke="#C6A66B"
                    fill="#C6A66B"
                    fillOpacity={0.2}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card className="p-5 lg:col-span-5">
            <h2 className="text-sm font-semibold text-[#243B64]">Distribusi Jenis Izin</h2>
            <p className="mb-4 text-xs text-[#5C6370]">Proporsi kategori perizinan tercatat.</p>
            {byCategory.length === 0 ? (
              <div className="flex h-[250px] items-center justify-center text-xs text-[#5C6370]">
                Belum ada data transaksi perizinan.
              </div>
            ) : (
              <div className="h-[250px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={byCategory}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="48%"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={2}
                    >
                      {byCategory.map((entry, idx) => (
                        <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#E5DFD3',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>

          {byDormitory.length > 0 && (
            <Card className="p-5 lg:col-span-12">
              <h2 className="text-sm font-semibold text-[#243B64]">Jumlah Izin Berdasarkan Asrama</h2>
              <p className="mb-4 text-xs text-[#5C6370]">Akumulasi perizinan aktif dan riwayat per asrama.</p>
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={byDormitory} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EFEAE0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#5C6370' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#5C6370' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#E5DFD3',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="jumlah" name="Jumlah Izin" fill="#243B64" radius={[6, 6, 0, 0]} maxBarSize={48} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Recent Activity / Action Queue Table */}
      <Card>
        <div className="flex items-center justify-between border-b border-[#EFEAE0] px-5 py-4">
          <h2 className="text-sm font-semibold text-[#243B64]">
            {role === 'petugas_gerbang' ? 'Daftar Izin Aktif & Antrean Gerbang' : 'Aktivitas Perizinan Terbaru'}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate(role === 'petugas_gerbang' ? 'gerbang' : 'perizinan')}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#243B64] hover:underline cursor-pointer"
          >
            Lihat Selengkapnya <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
        {(role === 'petugas_gerbang' ? pendingActionList : requests).length === 0 ? (
          <EmptyState
            icon={<FilePlus2 className="h-5 w-5" />}
            title="Belum Ada Data Perizinan"
            description="Setelah santri mengajukan izin atau admin membuat data master, seluruh transaksi aktual akan tampil di sini."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead>
                <tr className="border-b border-[#EFEAE0] bg-[#FAF8F4] text-xs font-medium text-[#5C6370]">
                  <th className="px-5 py-3">Santri</th>
                  <th className="px-4 py-3">Asrama</th>
                  <th className="px-4 py-3">Jenis Izin</th>
                  <th className="px-4 py-3">Tujuan</th>
                  <th className="px-4 py-3">Batas Kembali</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Gerbang</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEAE0]">
                {(role === 'petugas_gerbang' ? pendingActionList : requests).slice(0, 8).map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => onOpenRequest(r)}
                    className="hover:bg-[#FAF8F4] cursor-pointer transition-colors"
                  >
                    <td className="px-5 py-3">
                      <p className="font-medium text-[#30343B]">{r.studentName}</p>
                      <p className="font-mono text-[11px] text-[#5C6370] tabular-nums">{r.permissionNumber}</p>
                    </td>
                    <td className="px-4 py-3 text-[#5C6370]">{r.dormitoryName}</td>
                    <td className="px-4 py-3 text-[#30343B]">{r.categoryName}</td>
                    <td className="px-4 py-3 text-[#5C6370] max-w-[180px] truncate">{r.destination}</td>
                    <td className="px-4 py-3 text-xs text-[#5C6370] tabular-nums whitespace-nowrap">
                      {formatDateTimeID(r.plannedReturnAt)}
                    </td>
                    <td className="px-4 py-3">
                      <LeaveStatusBadge status={r.status} />
                    </td>
                    <td className="px-5 py-3 text-right">
                      <GateStatusBadge status={r.gateStatus} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

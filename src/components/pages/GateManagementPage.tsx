import { useEffect, useMemo, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff, LogIn, LogOut, Search, ShieldCheck, AlertTriangle } from 'lucide-react';
import type { LeaveRequest, QrToken, UserProfile, UserRole } from '../../lib/types';
import {
  performGateCheckIn,
  performGateCheckOut,
  verifyQrToken,
} from '../../services/sipesanService';
import { getFriendlyErrorMessage } from '../../lib/firebase';
import { computeMinutesLate, formatDateTimeID, formatDurationMinutes } from '../../lib/utils';
import { useToast } from '../../context/ToastContext';
import {
  Button,
  Card,
  EmptyState,
  FieldLabel,
  GateStatusBadge,
  Input,
  LeaveStatusBadge,
  PageHeader,
  Textarea,
} from '../ui/Primitives';

export function GateManagementPage({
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
  const [mode, setMode] = useState<'checkout' | 'checkin'>('checkout');
  const [queryText, setQueryText] = useState('');
  const [scanning, setScanning] = useState(false);
  const [selected, setSelected] = useState<LeaveRequest | null>(null);
  const [verifiedToken, setVerifiedToken] = useState<QrToken | null>(null);
  const [verifiedIdentity, setVerifiedIdentity] = useState(false);
  const [verifiedEscort, setVerifiedEscort] = useState(false);
  const [gateNote, setGateNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const actor = { uid: profile.uid, displayName: profile.displayName, role };

  const checkoutQueue = useMemo(
    () => requests.filter((r) => r.status === 'disetujui' && r.gateStatus === 'belum_keluar'),
    [requests],
  );
  const checkinQueue = useMemo(
    () =>
      requests.filter(
        (r) =>
          r.status === 'disetujui' &&
          ['sedang_keluar', 'terlambat_kembali', 'perlu_tindak_lanjut'].includes(r.gateStatus),
      ),
    [requests],
  );

  async function stopScanner() {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        scannerRef.current.clear();
      } catch {
        // ignore
      }
      scannerRef.current = null;
    }
    setScanning(false);
  }

  useEffect(() => {
    return () => {
      void stopScanner();
    };
  }, []);

  async function startScanner() {
    setVerifyError(null);
    setScanning(true);
    try {
      const scanner = new Html5Qrcode('sipesan-qr-reader');
      scannerRef.current = scanner;
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 230, height: 230 } },
        async (decodedText) => {
          await stopScanner();
          await lookupTokenOrNumber(decodedText);
        },
        () => undefined,
      );
    } catch {
      setScanning(false);
      setVerifyError('Kamera tidak dapat diakses. Gunakan pencarian manual nomor izin atau token QR.');
    }
  }

  async function lookupTokenOrNumber(raw: string) {
    const cleaned = raw.trim();
    if (!cleaned) return;
    setVerifyError(null);
    setSelected(null);
    setVerifiedToken(null);
    setVerifiedIdentity(false);
    setVerifiedEscort(false);
    setGateNote('');

    // Try matching token in Firestore first
    if (cleaned.startsWith('QR_') || cleaned.length >= 16) {
      const tok = await verifyQrToken(actor, cleaned);
      if (!tok) {
        setVerifyError('QR Code tidak valid, palsu, atau tidak terdaftar pada sistem SIPESAN.');
        showToast('QR Code ditolak: tidak valid.', 'error');
        return;
      }
      setVerifiedToken(tok);
      const found = requests.find((r) => r.id === tok.requestId);
      if (found) setSelected(found);
      else setVerifyError('Data izin untuk token QR tersebut tidak ditemukan.');
      return;
    }

    // Manual lookup by permission number or NIS
    const match = requests.find(
      (r) =>
        r.permissionNumber.toLowerCase() === cleaned.toLowerCase() ||
        r.studentNis.toLowerCase() === cleaned.toLowerCase(),
    );
    if (!match) {
      setVerifyError(`Nomor izin / NIS "${cleaned}" tidak ditemukan.`);
      return;
    }
    setSelected(match);
  }

  async function handleCheckout() {
    if (!selected) return;
    if (selected.status !== 'disetujui') {
      setVerifyError('Check-out ditolak: Izin belum disetujui sepenuhnya.');
      return;
    }
    if (selected.gateStatus !== 'belum_keluar') {
      setVerifyError('Check-out ditolak: Izin ini sudah pernah digunakan untuk check-out.');
      return;
    }
    if (!verifiedIdentity) {
      setVerifyError('Harap centang verifikasi identitas santri terlebih dahulu.');
      return;
    }
    setBusy(true);
    try {
      await performGateCheckOut(actor, selected, {
        verifiedIdentity,
        verifiedEscort,
        note: gateNote,
      });
      showToast(`Check-out berhasil: ${selected.studentName} (${selected.permissionNumber}).`);
      setSelected(null);
      setVerifiedToken(null);
      setGateNote('');
      await onRefresh();
    } catch (err) {
      setVerifyError(getFriendlyErrorMessage(err));
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleCheckin() {
    if (!selected) return;
    if (selected.gateStatus === 'sudah_kembali') {
      setVerifyError('Check-in ditolak: Santri sudah tercatat kembali sebelumnya.');
      return;
    }
    setBusy(true);
    try {
      const { lateMinutes } = await performGateCheckIn(actor, selected, gateNote);
      showToast(
        lateMinutes > 0
          ? `Check-in dicatat. Terlambat ${formatDurationMinutes(lateMinutes)}.`
          : `Check-in berhasil tepat waktu: ${selected.studentName}.`,
        lateMinutes > 0 ? 'gold' : 'info',
      );
      setSelected(null);
      setVerifiedToken(null);
      setGateNote('');
      await onRefresh();
    } catch (err) {
      setVerifyError(getFriendlyErrorMessage(err));
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  const activeList = mode === 'checkout' ? checkoutQueue : checkinQueue;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Gerbang & Scanner QR"
        description="Verifikasi surat izin digital, catat waktu keberangkatan (check-out), dan kedatangan kembali (check-in)."
        actions={
          <div className="flex rounded-lg border border-[#D8D2C6] bg-white p-1">
            <button
              type="button"
              onClick={() => { setMode('checkout'); setSelected(null); setVerifyError(null); }}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                mode === 'checkout' ? 'bg-[#243B64] text-white' : 'text-[#5C6370]'
              }`}
            >
              <LogOut className="h-3.5 w-3.5" />
              Check-Out ({checkoutQueue.length})
            </button>
            <button
              type="button"
              onClick={() => { setMode('checkin'); setSelected(null); setVerifyError(null); }}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                mode === 'checkin' ? 'bg-[#243B64] text-white' : 'text-[#5C6370]'
              }`}
            >
              <LogIn className="h-3.5 w-3.5" />
              Check-In ({checkinQueue.length})
            </button>
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Scanner + Manual Lookup */}
        <div className="lg:col-span-5 space-y-4">
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#243B64]">Pemindaian QR Code</h2>
              {scanning ? (
                <Button variant="danger" size="sm" onClick={stopScanner}>
                  <CameraOff className="h-4 w-4" />
                  Hentikan Kamera
                </Button>
              ) : (
                <Button size="sm" onClick={startScanner}>
                  <Camera className="h-4 w-4" />
                  Buka Kamera QR
                </Button>
              )}
            </div>

            <div
              id="sipesan-qr-reader"
              className={`overflow-hidden rounded-lg border border-[#EAE4D9] bg-[#F5F0E6] ${scanning ? 'min-h-[260px]' : 'hidden'}`}
            />

            {!scanning && (
              <div className="rounded-lg border border-dashed border-[#C6A66B] bg-[#F5F0E6]/60 px-4 py-8 text-center">
                <ShieldCheck className="mx-auto h-8 w-8 text-[#243B64]" />
                <p className="mt-2 text-xs text-[#5C6370]">
                  Tekan "Buka Kamera QR" atau masukkan nomor izin / token secara manual di bawah.
                </p>
              </div>
            )}

            <div className="pt-2 border-t border-[#EFEAE0]">
              <FieldLabel htmlFor="manual-qr">Pencarian Manual (No. Izin / Token QR / NIS)</FieldLabel>
              <div className="flex gap-2">
                <Input
                  id="manual-qr"
                  placeholder="IZN/... atau QR_..."
                  value={queryText}
                  onChange={(e) => setQueryText(e.target.value)}
                />
                <Button variant="secondary" onClick={() => lookupTokenOrNumber(queryText)}>
                  <Search className="h-4 w-4" />
                  Cek
                </Button>
              </div>
            </div>

            {verifyError && (
              <div className="flex items-start gap-2 rounded-lg border border-[#E5B8B8] bg-[#FDF2F2] px-3.5 py-2.5 text-xs text-[#9B2C2C]">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{verifyError}</span>
              </div>
            )}
          </Card>

          {/* Verification Result Card */}
          {selected && (
            <Card className="p-5 space-y-4 border-[#243B64]">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-xs text-[#5C6370] tabular-nums">{selected.permissionNumber}</p>
                  <h3 className="text-base font-semibold text-[#243B64]">{selected.studentName}</h3>
                  <p className="text-xs text-[#5C6370]">
                    NIS {selected.studentNis} · {selected.dormitoryName} ({selected.roomName || '-'})
                  </p>
                </div>
                <LeaveStatusBadge status={selected.status} />
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs rounded-lg bg-[#FAF8F4] p-3 border border-[#EAE4D9]">
                <div>
                  <span className="text-[#5C6370] block">Tujuan</span>
                  <span className="font-medium text-[#30343B]">{selected.destination}</span>
                </div>
                <div>
                  <span className="text-[#5C6370] block">Penjemput</span>
                  <span className="font-medium text-[#30343B]">{selected.escortName || '-'}</span>
                </div>
                <div>
                  <span className="text-[#5C6370] block">Batas Kembali</span>
                  <span className="font-medium text-[#30343B] tabular-nums">{formatDateTimeID(selected.plannedReturnAt)}</span>
                </div>
                <div>
                  <span className="text-[#5C6370] block">Status Gerbang</span>
                  <GateStatusBadge status={selected.gateStatus} />
                </div>
              </div>

              {verifiedToken && (
                <p className="text-[11px] text-[#5C6370] font-mono">
                  Token QR terverifikasi: {verifiedToken.token.slice(0, 14)}...
                </p>
              )}

              {selected.status === 'disetujui' && selected.gateStatus === 'belum_keluar' && (
                <div className="space-y-3 border-t border-[#EFEAE0] pt-3">
                  <label className="flex items-center gap-2 text-xs text-[#30343B]">
                    <input
                      type="checkbox"
                      checked={verifiedIdentity}
                      onChange={(e) => setVerifiedIdentity(e.target.checked)}
                    />
                    Identitas santri sesuai dengan surat izin digital.
                  </label>
                  <label className="flex items-center gap-2 text-xs text-[#30343B]">
                    <input
                      type="checkbox"
                      checked={verifiedEscort}
                      onChange={(e) => setVerifiedEscort(e.target.checked)}
                    />
                    Identitas pendamping / penjemput telah diperiksa (bila ada).
                  </label>
                  <Textarea
                    rows={2}
                    placeholder="Catatan petugas gerbang (opsional)"
                    value={gateNote}
                    onChange={(e) => setGateNote(e.target.value)}
                  />
                  <Button className="w-full" loading={busy} onClick={handleCheckout}>
                    <LogOut className="h-4 w-4" />
                    Konfirmasi Check-Out Santri
                  </Button>
                </div>
              )}

              {selected.status === 'disetujui' &&
                ['sedang_keluar', 'terlambat_kembali', 'perlu_tindak_lanjut'].includes(selected.gateStatus) && (
                  <div className="space-y-3 border-t border-[#EFEAE0] pt-3">
                    {computeMinutesLate(selected.plannedReturnAt) > 0 && (
                      <div className="rounded-lg bg-[#FDF2F2] border border-[#E5B8B8] px-3 py-2 text-xs text-[#9B2C2C]">
                        Terlambat {formatDurationMinutes(computeMinutesLate(selected.plannedReturnAt))} dari batas kembali.
                      </div>
                    )}
                    <Textarea
                      rows={2}
                      placeholder="Catatan kedatangan kembali (opsional)"
                      value={gateNote}
                      onChange={(e) => setGateNote(e.target.value)}
                    />
                    <Button variant="gold" className="w-full" loading={busy} onClick={handleCheckin}>
                      <LogIn className="h-4 w-4" />
                      Konfirmasi Check-In Kembali
                    </Button>
                  </div>
                )}
            </Card>
          )}
        </div>

        {/* Right: Active Queue */}
        <Card className="lg:col-span-7">
          <div className="border-b border-[#EFEAE0] px-5 py-4">
            <h2 className="text-sm font-semibold text-[#243B64]">
              {mode === 'checkout' ? 'Antrean Santri Siap Check-Out' : 'Daftar Santri Belum Kembali (Siap Check-In)'}
            </h2>
          </div>
          {activeList.length === 0 ? (
            <EmptyState
              icon={mode === 'checkout' ? <LogOut className="h-5 w-5" /> : <LogIn className="h-5 w-5" />}
              title={mode === 'checkout' ? 'Tidak Ada Antrean Check-Out' : 'Semua Santri Berada di Pesantren'}
              description={
                mode === 'checkout'
                  ? 'Izin yang telah disetujui penuh akan otomatis tampil di antrean ini.'
                  : 'Tidak ada santri yang sedang tercatat berada di luar pesantren.'
              }
            />
          ) : (
            <div className="divide-y divide-[#EFEAE0]">
              {activeList.map((r) => {
                const lateMins = computeMinutesLate(r.plannedReturnAt);
                return (
                  <div
                    key={r.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5 hover:bg-[#FAF8F4]"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-sm text-[#30343B]">
                        {r.studentName}{' '}
                        <span className="font-normal text-xs text-[#5C6370]">· {r.dormitoryName}</span>
                      </p>
                      <p className="text-xs text-[#5C6370] font-mono tabular-nums">
                        {r.permissionNumber} · Batas {formatDateTimeID(r.plannedReturnAt)}
                      </p>
                      {mode === 'checkin' && lateMins > 0 && (
                        <p className="mt-0.5 text-xs font-medium text-[#9B2C2C]">
                          Terlambat {formatDurationMinutes(lateMins)}
                        </p>
                      )}
                    </div>
                    <Button
                      size="sm"
                      variant={mode === 'checkin' ? 'gold' : 'primary'}
                      onClick={() => {
                        setSelected(r);
                        setVerifiedToken(null);
                        setVerifyError(null);
                        setVerifiedIdentity(false);
                        setVerifiedEscort(false);
                      }}
                    >
                      Pilih
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

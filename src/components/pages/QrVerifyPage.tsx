import { useState, type FormEvent } from 'react';
import { ShieldCheck, Search, AlertTriangle } from 'lucide-react';
import type { QrToken, UserProfile, UserRole } from '../../lib/types';
import { verifyQrToken } from '../../services/sipesanService';
import { formatDateTimeID } from '../../lib/utils';
import { Button, Card, FieldLabel, GateStatusBadge, Input, LeaveStatusBadge, PageHeader } from '../ui/Primitives';
import type { GateStatus, LeaveStatus } from '../../lib/types';

export function QrVerifyPage({ profile, role }: { profile: UserProfile; role: UserRole }) {
  const [tokenInput, setTokenInput] = useState('');
  const [result, setResult] = useState<QrToken | null>(null);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleVerify(e: FormEvent) {
    e.preventDefault();
    if (!tokenInput.trim()) return;
    setLoading(true);
    setSearched(true);
    try {
      const tok = await verifyQrToken({ uid: profile.uid, displayName: profile.displayName, role }, tokenInput.trim());
      setResult(tok);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader
        title="Verifikasi Token QR Izin"
        description="Periksa keaslian surat izin digital tanpa mengekspos data pribadi sensitif orang tua atau alamat rumah."
      />

      <Card className="p-6">
        <form onSubmit={handleVerify} className="space-y-4">
          <FieldLabel htmlFor="tok-check" required>Masukkan Token QR</FieldLabel>
          <div className="flex gap-2">
            <Input
              id="tok-check"
              placeholder="Contoh: QR_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              className="font-mono"
            />
            <Button type="submit" loading={loading}>
              <Search className="h-4 w-4" />
              Verifikasi
            </Button>
          </div>
        </form>
      </Card>

      {searched && !loading && !result && (
        <Card className="border-[#E5B8B8] bg-[#FDF2F2] p-6 text-center">
          <AlertTriangle className="mx-auto h-8 w-8 text-[#9B2C2C]" />
          <h2 className="mt-2 text-base font-semibold text-[#9B2C2C]">Token Tidak Valid atau Tidak Ditemukan</h2>
          <p className="mt-1 text-xs text-[#9B2C2C]/85">
            Surat izin ini tidak terdaftar atau kode QR telah dimodifikasi. Upaya verifikasi telah dicatat ke log gerbang.
          </p>
        </Card>
      )}

      {result && (
        <Card className="p-6 space-y-4 border-[#243B64]">
          <div className="flex items-center gap-3 border-b border-[#EFEAE0] pb-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#243B64] text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="font-mono text-xs text-[#5C6370]">{result.permissionNumber}</p>
              <h2 className="text-lg font-semibold text-[#243B64]">Surat Izin Terverifikasi</h2>
            </div>
          </div>

          <dl className="grid gap-3 sm:grid-cols-2 text-sm">
            <div>
              <dt className="text-[11px] text-[#5C6370]">Nama Santri</dt>
              <dd className="font-medium text-[#30343B]">{result.studentName}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-[#5C6370]">Asrama / Kamar</dt>
              <dd className="font-medium text-[#30343B]">{result.dormitoryName} · {result.roomName || '-'}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-[#5C6370]">Jenis Izin & Tujuan</dt>
              <dd className="font-medium text-[#30343B]">{result.categoryName} · {result.destination}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-[#5C6370]">Batas Kembali</dt>
              <dd className="text-xs font-medium tabular-nums text-[#30343B]">{formatDateTimeID(result.plannedReturnAt)}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-[#5C6370]">Status Persetujuan</dt>
              <dd className="mt-1"><LeaveStatusBadge status={result.status as LeaveStatus} /></dd>
            </div>
            <div>
              <dt className="text-[11px] text-[#5C6370]">Status Gerbang</dt>
              <dd className="mt-1"><GateStatusBadge status={result.gateStatus as GateStatus} /></dd>
            </div>
          </dl>
        </Card>
      )}
    </div>
  );
}

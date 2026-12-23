import { QRCodeSVG } from 'qrcode.react';
import { Download, Printer, X } from 'lucide-react';
import type { LeaveApproval, LeaveRequest, SystemSetting } from '../../lib/types';
import { BRAND_CREST_URL, formatDateID, formatDateTimeID, LEAVE_STATUS_META, ROLE_LABELS } from '../../lib/utils';
import { exportSingleLetterPdf } from '../../services/exportService';
import { Button } from '../ui/Primitives';

export function SuratIzinModal({
  open,
  onClose,
  request,
  approvals = [],
  settings,
}: {
  open: boolean;
  onClose: () => void;
  request: LeaveRequest | null;
  approvals?: LeaveApproval[];
  settings?: SystemSetting | null;
}) {
  if (!open || !request || request.status !== 'disetujui') return null;

  const pesantrenName = settings?.pesantrenName || 'Pondok Pesantren Modern Al-Amanah';
  const pesantrenAddress = settings?.pesantrenAddress || 'Jl. Raya Pesantren No. 12, Jawa Barat';
  const qrPayload = request.qrToken || '';

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[#1B2D4D]/65 p-4 backdrop-blur-[1px]">
      <div className="flex max-h-[95vh] w-full max-w-3xl flex-col rounded-xl border border-[#E5DFD3] bg-white shadow-xl">
        {/* Toolbar */}
        <div className="no-print flex items-center justify-between gap-3 border-b border-[#EAE4D9] px-6 py-3.5">
          <div>
            <h2 className="text-base font-semibold text-[#243B64]">Surat Izin Digital</h2>
            <p className="text-xs text-[#5C6370] font-mono tabular-nums">{request.permissionNumber}</p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => exportSingleLetterPdf(request, pesantrenName)}
            >
              <Download className="h-4 w-4" />
              Unduh PDF
            </Button>
            <Button size="sm" onClick={() => window.print()}>
              <Printer className="h-4 w-4" />
              Cetak
            </Button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-[#5C6370] hover:bg-[#F2F3F5] cursor-pointer"
              aria-label="Tutup surat izin"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Printable Official Letter Body */}
        <div className="print-only-letter overflow-y-auto p-6 sm:p-10">
          <div className="mx-auto max-w-2xl rounded-lg border border-[#D8D2C6] bg-white p-7 sm:p-9">
            {/* Letterhead */}
            <div className="flex items-center gap-4 border-b-2 border-[#243B64] pb-5">
              <img
                src={BRAND_CREST_URL}
                alt="Logo Pesantren"
                referrerPolicy="no-referrer"
                className="h-16 w-16 rounded-lg border border-[#E5DFD3] object-cover shrink-0"
              />
              <div className="flex-1 text-center">
                <p className="text-xs font-medium tracking-widest text-[#9B7E45] uppercase">
                  Sistem Informasi Perizinan Santri
                </p>
                <h3 className="mt-0.5 text-lg font-semibold text-[#243B64]">{pesantrenName}</h3>
                <p className="text-xs text-[#5C6370]">{pesantrenAddress}</p>
              </div>
              <div className="hidden sm:block w-16 shrink-0" />
            </div>

            {/* Title */}
            <div className="mt-6 text-center">
              <h4 className="text-base font-semibold tracking-wide text-[#243B64] underline decoration-[#C6A66B] underline-offset-4">
                SURAT IZIN KELUAR / PULANG SANTRI
              </h4>
              <p className="mt-1.5 font-mono text-xs text-[#5C6370] tabular-nums">
                Nomor: {request.permissionNumber}
              </p>
            </div>

            <p className="mt-6 text-sm leading-relaxed text-[#30343B]">
              Yang bertanda tangan di bawah ini memberikan izin resmi kepada santri:
            </p>

            {/* Details Grid */}
            <dl className="mt-4 divide-y divide-[#EFEAE0] rounded-lg border border-[#EAE4D9] text-sm">
              {[
                ['Nama Lengkap', request.studentName],
                ['Nomor Induk Santri (NIS)', request.studentNis],
                ['Asrama / Kamar', `${request.dormitoryName} · ${request.roomName || '-'}`],
                ['Jenis Izin', request.categoryName],
                ['Alasan Izin', request.reason],
                ['Tujuan', `${request.destination}${request.destinationAddress ? ` — ${request.destinationAddress}` : ''}`],
                ['Pendamping / Penjemput', request.escortName ? `${request.escortName} (${request.escortRelation || 'Wali'})` : 'Tidak wajib / Mandiri'],
                ['Waktu Keluar Direncanakan', formatDateTimeID(request.plannedExitAt)],
                ['Batas Waktu Kembali', formatDateTimeID(request.plannedReturnAt)],
                ['Status Persetujuan', LEAVE_STATUS_META[request.status].label],
              ].map(([label, value]) => (
                <div key={label} className="grid grid-cols-1 sm:grid-cols-12 gap-1 px-4 py-2.5">
                  <dt className="sm:col-span-5 text-xs font-medium text-[#5C6370]">{label}</dt>
                  <dd className="sm:col-span-7 text-sm font-medium text-[#30343B] tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>

            {/* Approvals & QR Code Verification */}
            <div className="mt-8 grid grid-cols-1 sm:grid-cols-12 items-center gap-6 border-t border-[#EAE4D9] pt-6">
              <div className="sm:col-span-7 space-y-3">
                <p className="text-xs font-semibold text-[#243B64]">Riwayat Persetujuan Elektronik</p>
                {approvals.length === 0 ? (
                  <p className="text-xs text-[#5C6370]">Disetujui secara resmi melalui sistem SIPESAN.</p>
                ) : (
                  <ul className="space-y-2">
                    {approvals.map((a) => (
                      <li key={a.id} className="text-xs text-[#30343B]">
                        <span className="font-medium text-[#243B64]">{a.approverName}</span>
                        <span className="text-[#5C6370]">
                          {' · '}
                          {ROLE_LABELS[a.approverRole as keyof typeof ROLE_LABELS] || a.approverRole}
                          {' · '}
                          {formatDateID(a.decidedAt)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="pt-2 text-[11px] leading-relaxed text-[#5C6370]">
                  QR Code di samping memuat token acak terenkripsi tanpa data pribadi sensitif. Hanya sah untuk satu kali proses check-out dan check-in di gerbang pesantren.
                </p>
              </div>

              <div className="sm:col-span-5 flex flex-col items-center justify-center rounded-lg border border-[#EAE4D9] bg-[#F5F0E6]/60 p-4">
                {qrPayload ? (
                  <>
                    <div className="rounded-md bg-white p-2.5 border border-[#E5DFD3]">
                      <QRCodeSVG
                        value={qrPayload}
                        size={136}
                        bgColor="#FFFFFF"
                        fgColor="#243B64"
                        level="M"
                      />
                    </div>
                    <p className="mt-2 font-mono text-[10px] text-[#5C6370] break-all text-center">
                      {qrPayload}
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-[#9B2C2C]">Token QR belum diterbitkan.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

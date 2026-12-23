import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { LeaveRequest, Student } from '../lib/types';
import { formatDateTimeID, formatDurationMinutes, GATE_STATUS_META, LEAVE_STATUS_META } from '../lib/utils';

export function exportLeaveRequestsToExcel(rows: LeaveRequest[], filename = 'Laporan_Perizinan_SIPESAN.xlsx') {
  const data = rows.map((r, i) => ({
    No: i + 1,
    'Nomor Izin': r.permissionNumber,
    NIS: r.studentNis,
    'Nama Santri': r.studentName,
    Asrama: r.dormitoryName,
    Kamar: r.roomName || '-',
    'Jenis Izin': r.categoryName,
    Tujuan: r.destination,
    Alasan: r.reason,
    'Rencana Keluar': formatDateTimeID(r.plannedExitAt),
    'Batas Kembali': formatDateTimeID(r.plannedReturnAt),
    'Waktu Keluar Aktual': r.actualExitAt ? formatDateTimeID(r.actualExitAt) : '-',
    'Waktu Kembali Aktual': r.actualReturnAt ? formatDateTimeID(r.actualReturnAt) : '-',
    'Status Persetujuan': LEAVE_STATUS_META[r.status]?.label || r.status,
    'Status Gerbang': GATE_STATUS_META[r.gateStatus]?.label || r.gateStatus,
    Keterlambatan: r.lateMinutes ? formatDurationMinutes(r.lateMinutes) : '-',
  }));

  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Perizinan');
  XLSX.writeFile(wb, filename);
}

export function exportLeaveRequestsToCsv(rows: LeaveRequest[], filename = 'Laporan_Perizinan_SIPESAN.csv') {
  const data = rows.map((r) => ({
    nomor_izin: r.permissionNumber,
    nis: r.studentNis,
    nama_santri: r.studentName,
    asrama: r.dormitoryName,
    jenis_izin: r.categoryName,
    tujuan: r.destination,
    rencana_keluar: formatDateTimeID(r.plannedExitAt),
    batas_kembali: formatDateTimeID(r.plannedReturnAt),
    status: LEAVE_STATUS_META[r.status]?.label || r.status,
    status_gerbang: GATE_STATUS_META[r.gateStatus]?.label || r.gateStatus,
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  const csv = XLSX.utils.sheet_to_csv(ws);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportLeaveRequestsToPdf(
  rows: LeaveRequest[],
  title = 'Laporan Perizinan Santri',
  pesantrenName = 'SIPESAN — Pesantren',
) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFillColor(36, 59, 100); // Navy #243B64
  doc.rect(0, 0, 297, 22, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.text(pesantrenName, 14, 10);
  doc.setFontSize(10);
  doc.text(`${title}  |  Dicetak: ${formatDateTimeID(new Date())}`, 14, 17);

  autoTable(doc, {
    startY: 28,
    head: [['No', 'No. Izin', 'NIS', 'Santri', 'Asrama', 'Jenis Izin', 'Tujuan', 'Batas Kembali', 'Status', 'Gerbang']],
    body: rows.map((r, i) => [
      String(i + 1),
      r.permissionNumber,
      r.studentNis,
      r.studentName,
      r.dormitoryName,
      r.categoryName,
      r.destination,
      formatDateTimeID(r.plannedReturnAt),
      LEAVE_STATUS_META[r.status]?.label || r.status,
      GATE_STATUS_META[r.gateStatus]?.label || r.gateStatus,
    ]),
    styles: { fontSize: 8, textColor: [48, 52, 59] },
    headStyles: { fillColor: [36, 59, 100], textColor: [255, 255, 255] },
    alternateRowStyles: { fillColor: [245, 240, 230] },
  });

  doc.save(`${title.replace(/\s+/g, '_')}.pdf`);
}

export function exportSingleLetterPdf(req: LeaveRequest, pesantrenName = 'Pondok Pesantren Modern Al-Amanah') {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.setFillColor(36, 59, 100);
  doc.rect(0, 0, 210, 32, 'F');
  doc.setFillColor(198, 166, 107);
  doc.rect(0, 32, 210, 2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text(pesantrenName.toUpperCase(), 105, 14, { align: 'center' });
  doc.setFontSize(10);
  doc.text('SURAT IZIN DIGITAL SANTRI — SIPESAN', 105, 23, { align: 'center' });

  doc.setTextColor(48, 52, 59);
  doc.setFontSize(12);
  doc.text(`Nomor: ${req.permissionNumber}`, 105, 44, { align: 'center' });

  autoTable(doc, {
    startY: 52,
    theme: 'grid',
    styles: { fontSize: 10, cellPadding: 4, textColor: [48, 52, 59] },
    headStyles: { fillColor: [245, 240, 230], textColor: [36, 59, 100] },
    body: [
      ['Nama Santri', req.studentName],
      ['NIS', req.studentNis],
      ['Asrama / Kamar', `${req.dormitoryName} / ${req.roomName || '-'}`],
      ['Jenis Izin', req.categoryName],
      ['Tujuan', `${req.destination}${req.destinationAddress ? ` (${req.destinationAddress})` : ''}`],
      ['Alasan', req.reason],
      ['Pendamping / Penjemput', req.escortName ? `${req.escortName} (${req.escortRelation || 'Wali'})` : '-'],
      ['Rencana Keluar', formatDateTimeID(req.plannedExitAt)],
      ['Batas Waktu Kembali', formatDateTimeID(req.plannedReturnAt)],
      ['Status Persetujuan', LEAVE_STATUS_META[req.status]?.label || req.status],
      ['Token Verifikasi QR', req.qrToken || '-'],
    ],
  });

  doc.setFontSize(9);
  doc.setTextColor(92, 99, 112);
  doc.text(
    'Dokumen ini diterbitkan secara elektronik oleh sistem SIPESAN dan hanya sah setelah diverifikasi melalui QR Code di gerbang pesantren.',
    105,
    275,
    { align: 'center', maxWidth: 170 },
  );
  doc.save(`Surat_Izin_${req.permissionNumber.replace(/\//g, '-')}.pdf`);
}

export function exportStudentsToExcel(students: Student[]) {
  const data = students.map((s, i) => ({
    No: i + 1,
    NIS: s.nis,
    Nama: s.fullName,
    Gender: s.gender,
    Kelas: s.gradeLevel,
    'Tahun Masuk': s.entryYear || '-',
    Asrama: s.dormitoryName,
    Kamar: s.roomName,
    'Nama Orang Tua': s.parentName || '-',
    'WhatsApp Ortu': s.parentWhatsapp || '-',
    Status: s.status,
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Santri');
  XLSX.writeFile(wb, 'Data_Santri_SIPESAN.xlsx');
}

export interface ImportedStudentRow {
  nis: string;
  fullName: string;
  gender: 'putra' | 'putri';
  gradeLevel: string;
  entryYear?: string;
  parentName?: string;
  parentWhatsapp?: string;
}

export async function parseStudentsSpreadsheet(file: File): Promise<ImportedStudentRow[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
  return raw
    .map((row) => ({
      nis: String(row.NIS ?? row.nis ?? '').trim().slice(0, 40),
      fullName: String(row.Nama ?? row.nama ?? row.fullName ?? '').trim().slice(0, 120),
      gender: (String(row.Gender ?? row.gender ?? 'putra').toLowerCase().includes('putri') ? 'putri' : 'putra') as 'putra' | 'putri',
      gradeLevel: String(row.Kelas ?? row.kelas ?? row.gradeLevel ?? 'X').trim().slice(0, 60) || 'X',
      entryYear: String(row['Tahun Masuk'] ?? row.entryYear ?? '').trim().slice(0, 10),
      parentName: String(row['Nama Orang Tua'] ?? row.parentName ?? '').trim().slice(0, 120),
      parentWhatsapp: String(row['WhatsApp Ortu'] ?? row.parentWhatsapp ?? '').trim().slice(0, 32),
    }))
    .filter((r) => r.nis.length >= 1 && r.fullName.length >= 1);
}

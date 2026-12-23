import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { FirestoreTime, GateStatus, LeaveStatus, UserRole } from './types';

export const APP_TIMEZONE = 'Asia/Jakarta';
export const BRAND_CREST_URL = '/src/assets/images/pesantren_crest_emblem_1798006630875.jpg';
export const LOGIN_CAMPUS_URL = '/src/assets/images/pesantren_campus_login_1798006633070.jpg';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function generateId(prefix = 'id'): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${hex}`;
}

export function generateQrToken(): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let out = 'QR_';
  for (let i = 0; i < bytes.length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

export function generatePermissionNumber(): string {
  const now = new Date();
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now); // YYYY-MM-DD
  const [y, m, d] = fmt.split('-');
  const bytes = new Uint8Array(2);
  crypto.getRandomValues(bytes);
  const suffix = (((bytes[0] << 8) | bytes[1]) % 9000 + 1000).toString();
  return `IZN/${y}${m}${d}/${suffix}`;
}

export function toDate(value: FirestoreTime): Date | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === 'string' || typeof value === 'number') {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof value === 'object' && 'toDate' in value && typeof value.toDate === 'function') {
    const d = value.toDate();
    return d instanceof Date && !Number.isNaN(d.getTime()) ? d : null;
  }
  return null;
}

export function formatDateTimeID(value: FirestoreTime): string {
  const d = toDate(value);
  if (!d) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: APP_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d) + ' WIB';
}

export function formatDateID(value: FirestoreTime): string {
  const d = toDate(value);
  if (!d) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: APP_TIMEZONE,
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(d);
}

export function computeMinutesLate(plannedReturnIso: string, referenceDate: Date = new Date()): number {
  const planned = new Date(plannedReturnIso);
  if (Number.isNaN(planned.getTime())) return 0;
  const diffMs = referenceDate.getTime() - planned.getTime();
  return diffMs > 0 ? Math.floor(diffMs / 60000) : 0;
}

export function isApproachingReturn(plannedReturnIso: string, withinHours = 3): boolean {
  const planned = new Date(plannedReturnIso);
  if (Number.isNaN(planned.getTime())) return false;
  const diffMs = planned.getTime() - Date.now();
  return diffMs > 0 && diffMs <= withinHours * 3600 * 1000;
}

export function formatDurationMinutes(mins: number): string {
  if (mins <= 0) return 'Tepat waktu';
  const days = Math.floor(mins / 1440);
  const hours = Math.floor((mins % 1440) / 60);
  const rem = mins % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days} hari`);
  if (hours > 0) parts.push(`${hours} jam`);
  if (rem > 0 && days === 0) parts.push(`${rem} menit`);
  return parts.join(' ');
}

export function getInitials(name: string): string {
  if (!name) return 'SP';
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase() || '')
    .join('');
}

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  kepala_asrama: 'Kepala Asrama / Mudir',
  pengurus: 'Pengurus / Musyrif',
  petugas_gerbang: 'Petugas Gerbang',
  santri: 'Santri',
  orang_tua: 'Orang Tua / Wali',
};

/**
 * STRICT ZERO-GREEN STATUS PALETTE
 * Uses only Navy (#243B64), Muted Gold (#C6A66B), Slate/Charcoal (#30343B), and Crimson (#9B2C2C).
 */
export const LEAVE_STATUS_META: Record<LeaveStatus, { label: string; className: string }> = {
  draft: {
    label: 'Draft',
    className: 'text-[#5C6370] bg-[#F2F3F5]',
  },
  menunggu_pengurus: {
    label: 'Menunggu Pengurus',
    className: 'text-[#7F642F] bg-[#F7F1E3]',
  },
  menunggu_orang_tua: {
    label: 'Menunggu Orang Tua',
    className: 'text-[#7F642F] bg-[#F7F1E3]',
  },
  menunggu_kepala_asrama: {
    label: 'Menunggu Mudir',
    className: 'text-[#243B64] bg-[#EDF1F7]',
  },
  disetujui: {
    label: 'Disetujui',
    className: 'text-[#FFFFFF] bg-[#243B64]',
  },
  ditolak: {
    label: 'Ditolak',
    className: 'text-[#9B2C2C] bg-[#FDF2F2]',
  },
  perlu_revisi: {
    label: 'Perlu Revisi',
    className: 'text-[#7F642F] bg-[#F7F1E3]',
  },
  dibatalkan: {
    label: 'Dibatalkan',
    className: 'text-[#5C6370] bg-[#F2F3F5]',
  },
};

export const GATE_STATUS_META: Record<GateStatus, { label: string; className: string }> = {
  belum_keluar: {
    label: 'Belum Keluar',
    className: 'text-[#5C6370] bg-[#F2F3F5]',
  },
  sedang_keluar: {
    label: 'Sedang Keluar',
    className: 'text-[#243B64] bg-[#EDF1F7]',
  },
  sudah_kembali: {
    label: 'Sudah Kembali',
    className: 'text-[#30343B] bg-[#EAE2D3]',
  },
  terlambat_kembali: {
    label: 'Terlambat Kembali',
    className: 'text-[#FFFFFF] bg-[#9B2C2C]',
  },
  perlu_tindak_lanjut: {
    label: 'Perlu Tindak Lanjut',
    className: 'text-[#9B2C2C] bg-[#FDF2F2]',
  },
};

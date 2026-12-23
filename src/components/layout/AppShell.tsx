import { useState, type ReactNode } from 'react';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Database,
  FilePlus2,
  FileSpreadsheet,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  Radar,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { NavKey, UserProfile, UserRole } from '../../lib/types';
import { BRAND_CREST_URL, cn, getInitials, ROLE_LABELS } from '../../lib/utils';

interface NavItem {
  key: NavKey;
  label: string;
  icon: typeof LayoutDashboard;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  {
    key: 'dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    roles: ['super_admin', 'kepala_asrama', 'pengurus', 'petugas_gerbang', 'santri', 'orang_tua'],
  },
  {
    key: 'ajukan_izin',
    label: 'Ajukan Izin',
    icon: FilePlus2,
    roles: ['santri', 'orang_tua', 'pengurus', 'super_admin'],
  },
  {
    key: 'perizinan',
    label: 'Data Perizinan',
    icon: ClipboardCheck,
    roles: ['super_admin', 'kepala_asrama', 'pengurus', 'santri', 'orang_tua'],
  },
  {
    key: 'gerbang',
    label: 'Gerbang & QR',
    icon: QrCode,
    roles: ['petugas_gerbang', 'super_admin'],
  },
  {
    key: 'monitoring',
    label: 'Monitoring Santri',
    icon: Radar,
    roles: ['super_admin', 'kepala_asrama', 'pengurus', 'petugas_gerbang'],
  },
  {
    key: 'verifikasi_qr',
    label: 'Verifikasi Token',
    icon: ShieldCheck,
    roles: ['super_admin', 'kepala_asrama', 'pengurus', 'petugas_gerbang'],
  },
  {
    key: 'master_data',
    label: 'Master Data',
    icon: Database,
    roles: ['super_admin', 'kepala_asrama', 'pengurus'],
  },
  {
    key: 'laporan',
    label: 'Laporan & Ekspor',
    icon: FileSpreadsheet,
    roles: ['super_admin', 'kepala_asrama', 'pengurus', 'petugas_gerbang'],
  },
  {
    key: 'notifikasi',
    label: 'Notifikasi',
    icon: Bell,
    roles: ['super_admin', 'kepala_asrama', 'pengurus', 'petugas_gerbang', 'santri', 'orang_tua'],
  },
  {
    key: 'pengaturan',
    label: 'Pengaturan',
    icon: Settings,
    roles: ['super_admin'],
  },
];

export function AppShell({
  activeNav,
  onSelectNav,
  profile,
  role,
  unreadCount,
  onOpenPasswordModal,
  onSignOut,
  children,
}: {
  activeNav: NavKey;
  onSelectNav: (nav: NavKey) => void;
  profile: UserProfile;
  role: UserRole;
  unreadCount: number;
  onOpenPasswordModal: () => void;
  onSignOut: () => void;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(role));
  const currentLabel = visibleNav.find((n) => n.key === activeNav)?.label || 'Dashboard';

  const handlePick = (key: NavKey) => {
    onSelectNav(key);
    setMobileOpen(false);
  };

  return (
    <div className="flex min-h-screen bg-[#F5F0E6] text-[#30343B]">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'no-print sticky top-0 hidden h-screen shrink-0 flex-col bg-[#243B64] text-white transition-all duration-200 lg:flex',
          collapsed ? 'w-[76px]' : 'w-[252px]',
        )}
      >
        {/* Brand */}
        <div className="flex h-16 items-center justify-between gap-2 border-b border-white/10 px-4">
          <div className="flex items-center gap-3 overflow-hidden">
            <img
              src={BRAND_CREST_URL}
              alt="Logo SIPESAN"
              referrerPolicy="no-referrer"
              className="h-9 w-9 shrink-0 rounded-lg border border-[#C6A66B]/40 bg-[#F5F0E6] object-cover"
            />
            {!collapsed && (
              <div className="min-w-0">
                <p className="font-[Montserrat] text-base font-semibold tracking-wide text-white leading-none">
                  SIPESAN
                </p>
                <p className="mt-1 truncate text-[11px] text-[#F5F0E6]/70">Perizinan Santri</p>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#F5F0E6]/75 hover:bg-white/10 hover:text-white lg:flex cursor-pointer"
            aria-label={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handlePick(item.key)}
                title={collapsed ? item.label : undefined}
                className={cn(
                  'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors duration-150 whitespace-nowrap cursor-pointer',
                  active
                    ? 'bg-[#C6A66B] text-[#1B2D4D]'
                    : 'text-[#F5F0E6]/85 hover:bg-white/10 hover:text-white',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
                {!collapsed && item.key === 'notifikasi' && unreadCount > 0 && (
                  <span
                    className={cn(
                      'ml-auto rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums',
                      active ? 'bg-[#1B2D4D] text-white' : 'bg-[#C6A66B] text-[#1B2D4D]',
                    )}
                  >
                    {unreadCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom User Controls */}
        <div className="border-t border-white/10 p-3 space-y-1">
          <button
            type="button"
            onClick={onOpenPasswordModal}
            title={collapsed ? 'Ganti Password' : undefined}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium text-[#F5F0E6]/80 hover:bg-white/10 hover:text-white whitespace-nowrap cursor-pointer"
          >
            <KeyRound className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Ganti Password</span>}
          </button>
          <button
            type="button"
            onClick={onSignOut}
            title={collapsed ? 'Keluar' : undefined}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium text-[#F5F0E6]/80 hover:bg-[#9B2C2C] hover:text-white whitespace-nowrap cursor-pointer"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Keluar</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-[#1B2D4D]/60" onClick={() => setMobileOpen(false)} />
          <aside className="relative flex h-full w-72 max-w-[85vw] flex-col bg-[#243B64] text-white shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
              <div className="flex items-center gap-3">
                <img
                  src={BRAND_CREST_URL}
                  alt="Logo SIPESAN"
                  referrerPolicy="no-referrer"
                  className="h-9 w-9 rounded-lg border border-[#C6A66B]/40 bg-[#F5F0E6] object-cover"
                />
                <span className="font-[Montserrat] text-base font-semibold">SIPESAN</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-1.5 text-white/80 hover:bg-white/10"
                aria-label="Tutup menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handlePick(item.key)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-lg px-3.5 py-3 text-sm font-medium',
                      active ? 'bg-[#C6A66B] text-[#1B2D4D]' : 'text-[#F5F0E6]/90 hover:bg-white/10',
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                    {item.key === 'notifikasi' && unreadCount > 0 && (
                      <span className="ml-auto rounded-md bg-[#C6A66B] px-1.5 py-0.5 text-[11px] font-semibold text-[#1B2D4D] tabular-nums">
                        {unreadCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="border-t border-white/10 p-3 space-y-1">
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenPasswordModal();
                }}
                className="flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm text-[#F5F0E6]/85 hover:bg-white/10"
              >
                <KeyRound className="h-4 w-4" />
                Ganti Password
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm text-[#F5F0E6]/85 hover:bg-[#9B2C2C]"
              >
                <LogOut className="h-4 w-4" />
                Keluar
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[#E5DFD3] bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#243B64] hover:bg-[#F5F0E6] lg:hidden cursor-pointer"
              aria-label="Buka menu navigasi"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-[#5C6370] whitespace-nowrap">SIPESAN</span>
              <span className="hidden sm:inline text-[#C6A66B]">/</span>
              <span className="truncate font-medium text-[#243B64] whitespace-nowrap">{currentLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onSelectNav('notifikasi')}
              className="relative flex h-10 w-10 items-center justify-center rounded-lg border border-[#EAE4D9] bg-white text-[#243B64] hover:bg-[#F5F0E6] transition-colors cursor-pointer"
              aria-label="Buka notifikasi"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-md bg-[#9B2C2C] px-1 text-[10px] font-semibold text-white tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>

            <div className="flex items-center gap-2.5 border-l border-[#EAE4D9] pl-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#243B64] text-xs font-semibold text-white">
                {getInitials(profile.displayName)}
              </div>
              <div className="hidden sm:block text-right leading-tight">
                <p className="max-w-[160px] truncate text-xs font-semibold text-[#30343B]">
                  {profile.displayName}
                </p>
                <p className="text-[11px] text-[#5C6370]">{ROLE_LABELS[role]}</p>
              </div>
            </div>
          </div>
        </header>

        {/* Scrollable Workspace Viewport */}
        <main className="mx-auto w-full max-w-[1380px] flex-1 p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}

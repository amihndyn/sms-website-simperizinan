import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginPage } from './components/auth/LoginPage';
import { VerifyEmailScreen } from './components/auth/VerifyEmailScreen';
import { ChangePasswordModal } from './components/auth/ChangePasswordModal';
import { AppShell } from './components/layout/AppShell';
import { SuratIzinModal } from './components/letter/SuratIzinModal';
import { DashboardPage } from './components/pages/DashboardPage';
import { SubmitLeavePage } from './components/pages/SubmitLeavePage';
import { LeaveRequestsPage } from './components/pages/LeaveRequestsPage';
import { GateManagementPage } from './components/pages/GateManagementPage';
import { MonitoringPage } from './components/pages/MonitoringPage';
import { MasterDataPage } from './components/pages/MasterDataPage';
import { ReportsPage } from './components/pages/ReportsPage';
import { NotificationsPage } from './components/pages/NotificationsPage';
import { SettingsPage } from './components/pages/SettingsPage';
import { QrVerifyPage } from './components/pages/QrVerifyPage';
import type {
  AppNotification,
  Dormitory,
  Employee,
  LeaveApproval,
  LeaveCategory,
  LeaveRequest,
  NavKey,
  ParentRecord,
  Room,
  Student,
  SystemSetting,
  UserProfile,
} from './lib/types';
import {
  getSystemSettings,
  listDormitories,
  listEmployees,
  listLeaveCategories,
  listLeaveRequests,
  listNotificationsForUser,
  listParents,
  listRooms,
  listStudents,
  listUsers,
} from './services/sipesanService';
import { getFriendlyErrorMessage } from './lib/firebase';

function SipesanWorkspace() {
  const { firebaseUser, profile, role, authReady, isVerified, signOut } = useAuth();
  const { showToast } = useToast();

  const [activeNav, setActiveNav] = useState<NavKey>('dashboard');
  const [dataLoading, setDataLoading] = useState(false);

  const [students, setStudents] = useState<Student[]>([]);
  const [dormitories, setDormitories] = useState<Dormitory[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [categories, setCategories] = useState<LeaveCategory[]>([]);
  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [parents, setParents] = useState<ParentRecord[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [settings, setSettings] = useState<SystemSetting | null>(null);

  const [selectedRequest, setSelectedRequest] = useState<LeaveRequest | null>(null);
  const [letterModal, setLetterModal] = useState<{ req: LeaveRequest; approvals: LeaveApproval[] } | null>(null);
  const [pwModalOpen, setPwModalOpen] = useState(false);

  const loadWorkspaceData = useCallback(async () => {
    if (!profile || !role || !isVerified) return;
    const actor = { uid: profile.uid, displayName: profile.displayName, role };
    setDataLoading(true);
    try {
      const [
        stList,
        drmList,
        rmList,
        catList,
        reqList,
        notifList,
        stg,
      ] = await Promise.all([
        listStudents(actor).catch(() => []),
        listDormitories().catch(() => []),
        listRooms().catch(() => []),
        listLeaveCategories().catch(() => []),
        listLeaveRequests(actor).catch(() => []),
        listNotificationsForUser(profile.uid).catch(() => []),
        getSystemSettings(),
      ]);

      setStudents(stList);
      setDormitories(drmList);
      setRooms(rmList);
      setCategories(catList);
      setRequests(reqList);
      setNotifications(notifList);
      setSettings(stg);

      if (['super_admin', 'kepala_asrama', 'pengurus'].includes(role)) {
        const uList = await listUsers(actor).catch(() => []);
        setUsers(uList);
      }
      if (['super_admin', 'kepala_asrama'].includes(role)) {
        const [eList, pList] = await Promise.all([
          listEmployees().catch(() => []),
          listParents(actor).catch(() => []),
        ]);
        setEmployees(eList);
        setParents(pList);
      }
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setDataLoading(false);
    }
  }, [profile, role, isVerified, showToast]);

  useEffect(() => {
    if (authReady && firebaseUser && isVerified && profile && role) {
      void loadWorkspaceData();
    }
  }, [authReady, firebaseUser, isVerified, profile, role, loadWorkspaceData]);

  // Loading gate
  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F0E6]">
        <div className="flex flex-col items-center gap-3 text-[#243B64]">
          <Loader2 className="h-7 w-7 animate-spin" />
          <p className="text-sm font-medium">Memuat sistem SIPESAN...</p>
        </div>
      </div>
    );
  }

  // Unauthenticated -> Unified Email & Password Login
  if (!firebaseUser) {
    return <LoginPage />;
  }

  // Authenticated but Email not yet verified
  if (!isVerified) {
    return <VerifyEmailScreen />;
  }

  // Authenticated & verified, awaiting valid role assignment
  if (!profile || !role) {
    return <LoginPage />;
  }

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <>
      <AppShell
        activeNav={activeNav}
        onSelectNav={setActiveNav}
        profile={profile}
        role={role}
        unreadCount={unreadCount}
        onOpenPasswordModal={() => setPwModalOpen(true)}
        onSignOut={signOut}
      >
        {activeNav === 'dashboard' && (
          <DashboardPage
            profile={profile}
            role={role}
            students={students}
            requests={requests}
            categories={categories}
            onNavigate={setActiveNav}
            onOpenRequest={(req) => {
              setSelectedRequest(req);
              setActiveNav('perizinan');
            }}
            onOpenLetter={(req) => setLetterModal({ req, approvals: [] })}
          />
        )}

        {activeNav === 'ajukan_izin' && (
          <SubmitLeavePage
            profile={profile}
            role={role}
            students={students}
            categories={categories}
            onCreated={async () => {
              await loadWorkspaceData();
              setActiveNav('perizinan');
            }}
          />
        )}

        {activeNav === 'perizinan' && (
          <LeaveRequestsPage
            profile={profile}
            role={role}
            requests={requests}
            loading={dataLoading}
            selectedRequest={selectedRequest}
            onSelectRequest={setSelectedRequest}
            onRefresh={loadWorkspaceData}
            onOpenLetter={(req, approvals = []) => setLetterModal({ req, approvals })}
            onGoSubmit={() => setActiveNav('ajukan_izin')}
          />
        )}

        {activeNav === 'gerbang' && (
          <GateManagementPage
            profile={profile}
            role={role}
            requests={requests}
            onRefresh={loadWorkspaceData}
          />
        )}

        {activeNav === 'monitoring' && (
          <MonitoringPage
            profile={profile}
            role={role}
            requests={requests}
            onRefresh={loadWorkspaceData}
          />
        )}

        {activeNav === 'verifikasi_qr' && (
          <QrVerifyPage profile={profile} role={role} />
        )}

        {activeNav === 'master_data' && (
          <MasterDataPage
            profile={profile}
            role={role}
            students={students}
            dormitories={dormitories}
            rooms={rooms}
            categories={categories}
            users={users}
            employees={employees}
            parents={parents}
            onRefresh={loadWorkspaceData}
          />
        )}

        {activeNav === 'laporan' && (
          <ReportsPage role={role} requests={requests} settings={settings} />
        )}

        {activeNav === 'notifikasi' && (
          <NotificationsPage
            notifications={notifications}
            onRefresh={loadWorkspaceData}
            onOpenRequestById={(reqId) => {
              const found = requests.find((r) => r.id === reqId);
              if (found) {
                setSelectedRequest(found);
                setActiveNav('perizinan');
              }
            }}
          />
        )}

        {activeNav === 'pengaturan' && (
          <SettingsPage
            profile={profile}
            role={role}
            settings={settings}
            categoriesCount={categories.length}
            onRefresh={loadWorkspaceData}
          />
        )}
      </AppShell>

      <SuratIzinModal
        open={Boolean(letterModal)}
        onClose={() => setLetterModal(null)}
        request={letterModal?.req || null}
        approvals={letterModal?.approvals || []}
        settings={settings}
      />

      <ChangePasswordModal
        open={pwModalOpen || Boolean(profile.mustChangePassword)}
        forced={Boolean(profile.mustChangePassword)}
        onClose={() => setPwModalOpen(false)}
      />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <SipesanWorkspace />
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}

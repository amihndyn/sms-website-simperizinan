import { useState } from 'react';
import { MailCheck, RefreshCw, LogOut } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { getFriendlyErrorMessage } from '../../lib/firebase';
import { Button } from '../ui/Primitives';

export function VerifyEmailScreen() {
  const { firebaseUser, resendVerification, refreshSession, signOut } = useAuth();
  const { showToast } = useToast();
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);

  async function handleResend() {
    setSending(true);
    try {
      await resendVerification();
      showToast('Email verifikasi telah dikirim ulang.', 'gold');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSending(false);
    }
  }

  async function handleCheck() {
    setChecking(true);
    try {
      await refreshSession();
      showToast('Status verifikasi diperiksa.');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F5F0E6] p-6">
      <div className="w-full max-w-md rounded-xl border border-[#E5DFD3] bg-white p-8 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-[#F7F1E3] text-[#9B7E45]">
          <MailCheck className="h-7 w-7" />
        </div>
        <h1 className="text-xl font-semibold text-[#243B64]">Verifikasi Email Diperlukan</h1>
        <p className="mt-2 text-sm leading-relaxed text-[#5C6370]">
          Demi keamanan data santri, silakan klik tautan verifikasi yang telah kami kirim ke{' '}
          <span className="font-medium text-[#30343B]">{firebaseUser?.email}</span>.
        </p>
        <div className="mt-6 flex flex-col gap-2.5">
          <Button onClick={handleCheck} loading={checking} className="w-full">
            <RefreshCw className="h-4 w-4" />
            Saya Sudah Memverifikasi
          </Button>
          <Button variant="secondary" onClick={handleResend} loading={sending} className="w-full">
            Kirim Ulang Email Verifikasi
          </Button>
          <Button variant="ghost" onClick={signOut} className="w-full">
            <LogOut className="h-4 w-4" />
            Keluar Akun
          </Button>
        </div>
      </div>
    </div>
  );
}

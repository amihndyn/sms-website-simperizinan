import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, KeyRound, Lock, Mail, ArrowLeft } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { getFriendlyErrorMessage } from '../../lib/firebase';
import { loginSchema } from '../../lib/validation';
import { BRAND_CREST_URL, LOGIN_CAMPUS_URL } from '../../lib/utils';
import { Button, FieldLabel, Input } from '../ui/Primitives';

export function LoginPage() {
  const { signIn, registerFirstAdmin, resetPassword, accessError } = useAuth();
  const { showToast } = useToast();

  const [mode, setMode] = useState<'login' | 'reset' | 'setup'>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);
    setSuccessMsg(null);
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setLocalError(parsed.error.issues[0]?.message || 'Periksa kembali email dan password.');
      return;
    }
    setLoading(true);
    try {
      await signIn(parsed.data.email, parsed.data.password);
    } catch (err) {
      setLocalError(getFriendlyErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleReset(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);
    setSuccessMsg(null);
    if (!email.trim().includes('@')) {
      setLocalError('Masukkan alamat email yang valid.');
      return;
    }
    setLoading(true);
    try {
      await resetPassword(email);
      setSuccessMsg('Tautan reset password telah dikirim ke email Anda. Periksa kotak masuk atau folder spam.');
      showToast('Email reset password dikirim.', 'gold');
    } catch (err) {
      setLocalError(getFriendlyErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleSetup(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);
    setSuccessMsg(null);
    if (displayName.trim().length < 2) {
      setLocalError('Nama lengkap minimal 2 karakter.');
      return;
    }
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setLocalError(parsed.error.issues[0]?.message || 'Periksa email dan password.');
      return;
    }
    setLoading(true);
    try {
      await registerFirstAdmin(displayName.trim(), parsed.data.email, parsed.data.password);
      showToast('Akun dibuat. Silakan cek email Anda untuk verifikasi.', 'gold');
    } catch (err) {
      setLocalError(getFriendlyErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-12 bg-[#F5F0E6]">
      {/* Left Architectural Editorial Panel */}
      <div className="relative hidden lg:col-span-6 lg:flex flex-col justify-between overflow-hidden bg-[#243B64]">
        <img
          src={LOGIN_CAMPUS_URL}
          alt="Arsitektur halaman pesantren modern SIPESAN"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#1B2D4D]/95 via-[#243B64]/65 to-[#243B64]/75" />

        <div className="relative z-10 p-10">
          <div className="flex items-center gap-3.5">
            <img
              src={BRAND_CREST_URL}
              alt="Lambang SIPESAN"
              referrerPolicy="no-referrer"
              className="h-12 w-12 rounded-lg border border-[#C6A66B]/50 bg-[#F5F0E6] object-cover"
            />
            <div>
              <p className="font-[Montserrat] text-lg font-semibold tracking-wide text-white">SIPESAN</p>
              <p className="text-xs text-[#F5F0E6]/80">Sistem Informasi Perizinan Santri</p>
            </div>
          </div>
        </div>

        <div className="relative z-10 p-10 max-w-lg">
          <h1 className="text-3xl font-semibold leading-tight text-white">
            Tertib Administrasi Perizinan Pesantren Secara Digital
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-[#F5F0E6]/85">
            Satu portal terpadu untuk pengajuan izin santri, pemeriksaan pengurus, konfirmasi orang tua, penerbitan surat izin ber-QR Code, pencatatan gerbang, hingga pemantauan keterlambatan secara akurat.
          </p>
          <div className="mt-8 grid grid-cols-3 gap-4 border-t border-white/15 pt-6 text-white/90">
            <div>
              <p className="font-[Montserrat] text-lg font-semibold text-[#C6A66B]">6 Role</p>
              <p className="text-xs text-[#F5F0E6]/75">Akses Terverifikasi</p>
            </div>
            <div>
              <p className="font-[Montserrat] text-lg font-semibold text-[#C6A66B]">QR Code</p>
              <p className="text-xs text-[#F5F0E6]/75">Validasi Gerbang</p>
            </div>
            <div>
              <p className="font-[Montserrat] text-lg font-semibold text-[#C6A66B]">WIB</p>
              <p className="text-xs text-[#F5F0E6]/75">Asia/Jakarta</p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Single Email & Password Login Form */}
      <div className="flex lg:col-span-6 items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md rounded-xl border border-[#E5DFD3] bg-white p-7 sm:p-9">
          <div className="mb-7 flex items-center gap-3 lg:hidden">
            <img
              src={BRAND_CREST_URL}
              alt="Lambang SIPESAN"
              referrerPolicy="no-referrer"
              className="h-10 w-10 rounded-lg border border-[#E5DFD3] object-cover"
            />
            <div>
              <p className="font-[Montserrat] text-base font-semibold text-[#243B64]">SIPESAN</p>
              <p className="text-xs text-[#5C6370]">Sistem Informasi Perizinan Santri</p>
            </div>
          </div>

          {mode === 'login' && (
            <>
              <h2 className="text-2xl font-semibold text-[#243B64]">Masuk ke SIPESAN</h2>
              <p className="mt-1.5 text-sm text-[#5C6370]">
                Gunakan email dan password resmi pesantren. Sistem akan mengarahkan Anda sesuai hak akses akun secara otomatis.
              </p>

              {(localError || accessError) && (
                <div className="mt-5 rounded-lg border border-[#E5B8B8] bg-[#FDF2F2] px-4 py-3 text-xs leading-relaxed text-[#9B2C2C]">
                  {localError || accessError}
                </div>
              )}

              <form onSubmit={handleLogin} className="mt-6 space-y-4">
                <div>
                  <FieldLabel htmlFor="login-email" required>Alamat Email</FieldLabel>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8E95A2]" />
                    <Input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      placeholder="nama@pesantren.sch.id"
                      className="pl-10"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="login-password" className="text-xs font-medium text-[#30343B]">
                      Password <span className="text-[#9B2C2C]">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('reset');
                        setLocalError(null);
                        setSuccessMsg(null);
                      }}
                      className="text-xs font-medium text-[#243B64] hover:underline cursor-pointer"
                    >
                      Lupa password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8E95A2]" />
                    <Input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      placeholder="Masukkan password akun"
                      className="pl-10 pr-10"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8E95A2] hover:text-[#243B64] cursor-pointer"
                      aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <Button type="submit" size="lg" className="w-full" loading={loading}>
                  Masuk
                </Button>
              </form>

              <div className="mt-6 border-t border-[#EFEAE0] pt-5 text-center">
                <p className="text-xs text-[#5C6370]">
                  Akun pengguna baru dikelola dan dibuat oleh administrator pesantren.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setMode('setup');
                    setLocalError(null);
                    setSuccessMsg(null);
                  }}
                  className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#243B64] hover:underline cursor-pointer"
                >
                  <KeyRound className="h-3.5 w-3.5 text-[#C6A66B]" />
                  Aktivasi awal akun administrator
                </button>
              </div>
            </>
          )}

          {mode === 'reset' && (
            <>
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setLocalError(null);
                  setSuccessMsg(null);
                }}
                className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-[#243B64] hover:underline cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Kembali ke Login
              </button>
              <h2 className="text-2xl font-semibold text-[#243B64]">Reset Password</h2>
              <p className="mt-1.5 text-sm text-[#5C6370]">
                Masukkan email terdaftar Anda untuk menerima tautan pembaruan password.
              </p>

              {localError && (
                <div className="mt-4 rounded-lg border border-[#E5B8B8] bg-[#FDF2F2] px-4 py-3 text-xs text-[#9B2C2C]">
                  {localError}
                </div>
              )}
              {successMsg && (
                <div className="mt-4 rounded-lg border border-[#DFCBA4] bg-[#F7F1E3] px-4 py-3 text-xs text-[#30343B]">
                  {successMsg}
                </div>
              )}

              <form onSubmit={handleReset} className="mt-5 space-y-4">
                <div>
                  <FieldLabel htmlFor="reset-email" required>Alamat Email</FieldLabel>
                  <Input
                    id="reset-email"
                    type="email"
                    placeholder="nama@pesantren.sch.id"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <Button type="submit" size="lg" className="w-full" loading={loading}>
                  Kirim Tautan Reset
                </Button>
              </form>
            </>
          )}

          {mode === 'setup' && (
            <>
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setLocalError(null);
                  setSuccessMsg(null);
                }}
                className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-[#243B64] hover:underline cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Kembali ke Login
              </button>
              <h2 className="text-2xl font-semibold text-[#243B64]">Aktivasi Awal Admin</h2>
              <p className="mt-1.5 text-sm text-[#5C6370]">
                Daftarkan email administrator utama yang ditetapkan untuk SIPESAN (verifikasi email wajib sebelum akses aktif).
              </p>

              {localError && (
                <div className="mt-4 rounded-lg border border-[#E5B8B8] bg-[#FDF2F2] px-4 py-3 text-xs text-[#9B2C2C]">
                  {localError}
                </div>
              )}

              <form onSubmit={handleSetup} className="mt-5 space-y-4">
                <div>
                  <FieldLabel htmlFor="setup-name" required>Nama Lengkap</FieldLabel>
                  <Input
                    id="setup-name"
                    type="text"
                    placeholder="Nama Administrator"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="setup-email" required>Email Administrator</FieldLabel>
                  <Input
                    id="setup-email"
                    type="email"
                    placeholder="admin@pesantren.sch.id"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="setup-pass" required>Password</FieldLabel>
                  <Input
                    id="setup-pass"
                    type="password"
                    placeholder="Minimal 8 karakter"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>
                <Button type="submit" size="lg" className="w-full" loading={loading}>
                  Daftarkan & Kirim Verifikasi
                </Button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

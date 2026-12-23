import { useState, type FormEvent } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { getFriendlyErrorMessage } from '../../lib/firebase';
import { Button, FieldLabel, Input, Modal } from '../ui/Primitives';

export function ChangePasswordModal({
  open,
  onClose,
  forced = false,
}: {
  open: boolean;
  onClose: () => void;
  forced?: boolean;
}) {
  const { changePassword } = useAuth();
  const { showToast } = useToast();
  const [nextPass, setNextPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (nextPass.length < 8) {
      setError('Password baru minimal 8 karakter.');
      return;
    }
    if (nextPass !== confirmPass) {
      setError('Konfirmasi password tidak cocok.');
      return;
    }
    setLoading(true);
    try {
      await changePassword(nextPass);
      showToast('Password berhasil diperbarui.');
      setNextPass('');
      setConfirmPass('');
      onClose();
    } catch (err) {
      setError(getFriendlyErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={forced ? () => undefined : onClose}
      title={forced ? 'Ganti Password Sementara' : 'Ubah Password Akun'}
      subtitle={forced ? 'Demi keamanan akun, mohon ganti password sementara pada login pertama Anda.' : undefined}
      maxWidth="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-[#E5B8B8] bg-[#FDF2F2] px-3.5 py-2.5 text-xs text-[#9B2C2C]">
            {error}
          </div>
        )}
        <div>
          <FieldLabel htmlFor="new-pass" required>Password Baru</FieldLabel>
          <Input
            id="new-pass"
            type="password"
            placeholder="Minimal 8 karakter"
            value={nextPass}
            onChange={(e) => setNextPass(e.target.value)}
            required
          />
        </div>
        <div>
          <FieldLabel htmlFor="confirm-pass" required>Ulangi Password Baru</FieldLabel>
          <Input
            id="confirm-pass"
            type="password"
            placeholder="Ketik ulang password baru"
            value={confirmPass}
            onChange={(e) => setConfirmPass(e.target.value)}
            required
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          {!forced && (
            <Button type="button" variant="secondary" onClick={onClose}>
              Batal
            </Button>
          )}
          <Button type="submit" loading={loading}>
            Simpan Password
          </Button>
        </div>
      </form>
    </Modal>
  );
}

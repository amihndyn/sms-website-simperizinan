import { useState, type FormEvent } from 'react';
import { Sparkles, Save } from 'lucide-react';
import type { SystemSetting, UserProfile, UserRole } from '../../lib/types';
import { initializeDefaultMasterConfig, saveSystemSettings } from '../../services/sipesanService';
import { getFriendlyErrorMessage } from '../../lib/firebase';
import { useToast } from '../../context/ToastContext';
import { Button, Card, FieldLabel, Input, PageHeader } from '../ui/Primitives';

export function SettingsPage({
  profile,
  role,
  settings,
  categoriesCount,
  onRefresh,
}: {
  profile: UserProfile;
  role: UserRole;
  settings: SystemSetting | null;
  categoriesCount: number;
  onRefresh: () => Promise<void>;
}) {
  const { showToast } = useToast();
  const [pesantrenName, setPesantrenName] = useState(
    settings?.pesantrenName || 'Pondok Pesantren Modern Al-Amanah',
  );
  const [pesantrenAddress, setPesantrenAddress] = useState(
    settings?.pesantrenAddress || 'Jl. Raya Pesantren No. 12, Jawa Barat',
  );
  const [pesantrenPhone, setPesantrenPhone] = useState(settings?.pesantrenPhone || '');
  const [timezone, setTimezone] = useState(settings?.timezone || 'Asia/Jakarta');
  const [defaultParentApproval, setDefaultParentApproval] = useState(
    settings?.defaultParentApproval ?? true,
  );
  const [whatsappEnabled, setWhatsappEnabled] = useState(settings?.whatsappEnabled ?? false);
  const [saving, setSaving] = useState(false);

  const actor = { uid: profile.uid, displayName: profile.displayName, role };

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await saveSystemSettings(actor, {
        pesantrenName,
        pesantrenAddress,
        pesantrenPhone,
        timezone,
        defaultParentApproval,
        whatsappEnabled,
      });
      showToast('Pengaturan pesantren berhasil disimpan.');
      await onRefresh();
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleInitDefaults() {
    setSaving(true);
    try {
      await initializeDefaultMasterConfig(actor);
      showToast('5 kategori izin standar dan pengaturan awal berhasil dibuat.');
      await onRefresh();
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader
        title="Pengaturan Sistem"
        description="Konfigurasi identitas lembaga pada surat izin digital, zona waktu, dan alur konfirmasi default."
      />

      {categoriesCount === 0 && (
        <Card className="border-[#DFCBA4] bg-[#F7F1E3]/70 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-[#243B64]">Inisialisasi Kategori Izin Standar</h2>
            <p className="mt-0.5 text-xs text-[#5C6370]">
              Tambahkan 5 kategori izin awal (Keluar Sementara, Pulang, Berobat, Kegiatan Luar, Khusus) sekali klik.
            </p>
          </div>
          <Button variant="gold" size="sm" loading={saving} onClick={handleInitDefaults}>
            <Sparkles className="h-4 w-4" />
            Buat Kategori Awal
          </Button>
        </Card>
      )}

      <Card className="p-6">
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <FieldLabel htmlFor="set-name" required>Nama Pesantren</FieldLabel>
            <Input id="set-name" value={pesantrenName} onChange={(e) => setPesantrenName(e.target.value)} required />
          </div>
          <div>
            <FieldLabel htmlFor="set-addr">Alamat Lengkap</FieldLabel>
            <Input id="set-addr" value={pesantrenAddress} onChange={(e) => setPesantrenAddress(e.target.value)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="set-phone">Nomor Telepon Pesantren</FieldLabel>
              <Input id="set-phone" value={pesantrenPhone} onChange={(e) => setPesantrenPhone(e.target.value)} />
            </div>
            <div>
              <FieldLabel htmlFor="set-tz">Zona Waktu</FieldLabel>
              <Input id="set-tz" value={timezone} onChange={(e) => setTimezone(e.target.value)} />
            </div>
          </div>

          <div className="space-y-2.5 border-t border-[#EFEAE0] pt-4 text-sm text-[#30343B]">
            <label className="flex items-center gap-2.5">
              <input
                type="checkbox"
                checked={defaultParentApproval}
                onChange={(e) => setDefaultParentApproval(e.target.checked)}
              />
              Aktifkan konfirmasi orang tua sebagai standar pada kategori baru
            </label>
            <label className="flex items-center gap-2.5">
              <input
                type="checkbox"
                checked={whatsappEnabled}
                onChange={(e) => setWhatsappEnabled(e.target.checked)}
              />
              Integrasi notifikasi WhatsApp eksternal (opsional — sistem tetap berjalan normal tanpa WhatsApp)
            </label>
          </div>

          <div className="flex justify-end pt-2">
            <Button type="submit" loading={saving}>
              <Save className="h-4 w-4" />
              Simpan Pengaturan
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

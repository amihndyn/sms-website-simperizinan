import { Bell, CheckCheck } from 'lucide-react';
import type { AppNotification } from '../../lib/types';
import { markAllNotificationsRead, markNotificationRead } from '../../services/sipesanService';
import { formatDateTimeID } from '../../lib/utils';
import { Button, Card, EmptyState, PageHeader } from '../ui/Primitives';

export function NotificationsPage({
  notifications,
  onRefresh,
  onOpenRequestById,
}: {
  notifications: AppNotification[];
  onRefresh: () => Promise<void>;
  onOpenRequestById: (requestId: string) => void;
}) {
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Notifikasi"
        description="Pemberitahuan internal terkait pengajuan izin, persetujuan, keberangkatan, dan keterlambatan santri."
        actions={
          unreadCount > 0 && (
            <Button
              variant="secondary"
              size="sm"
              onClick={async () => {
                await markAllNotificationsRead(notifications);
                await onRefresh();
              }}
            >
              <CheckCheck className="h-4 w-4" />
              Tandai Semua Dibaca
            </Button>
          )
        }
      />

      <Card>
        {notifications.length === 0 ? (
          <EmptyState
            icon={<Bell className="h-5 w-5" />}
            title="Belum Ada Notifikasi"
            description="Setiap perubahan status izin dan aktivitas gerbang akan muncul di sini."
          />
        ) : (
          <div className="divide-y divide-[#EFEAE0]">
            {notifications.map((n) => (
              <div
                key={n.id}
                onClick={async () => {
                  if (!n.isRead) {
                    await markNotificationRead(n.id);
                    await onRefresh();
                  }
                  if (n.requestId) onOpenRequestById(n.requestId);
                }}
                className={`px-5 py-4 cursor-pointer transition-colors ${
                  n.isRead ? 'bg-white hover:bg-[#FAF8F4]' : 'bg-[#F7F1E3]/55 hover:bg-[#F7F1E3]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <p className={`text-sm ${n.isRead ? 'font-medium text-[#30343B]' : 'font-semibold text-[#243B64]'}`}>
                    {n.title}
                  </p>
                  <span className="shrink-0 text-[11px] text-[#5C6370] tabular-nums">
                    {formatDateTimeID(n.createdAt)}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#5C6370]">{n.message}</p>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

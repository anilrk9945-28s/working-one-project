import { useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import api from '../../services/api';
import { NotificationItem } from '../../types';

export default function StudentNotificationsPage() {
  const [items, setItems] = useState<NotificationItem[]>([]);

  const load = async () => {
    const res = await api.get<{ notifications: NotificationItem[] }>('/notifications');
    setItems(res.data.notifications);
  };

  useEffect(() => {
    load();
  }, []);

  const markRead = async (id: number) => {
    await api.patch(`/notifications/${id}/read`);
    load();
  };

  const markAll = async () => {
    await api.patch('/notifications/read-all');
    load();
  };

  return (
    <DashboardLayout
      title="Notifications"
      subtitle="Stay updated on application reviews, certificate verification, and matching opportunities"
    >
      <div className="space-y-4">
        <div className="flex justify-end">
          <button
            type="button"
            onClick={markAll}
            className="px-4 py-2 rounded-xl btn-aubergine text-xs font-semibold flex items-center gap-1.5"
          >
            <CheckCheck className="w-4 h-4 text-[#EAAA00]" /> Mark all as read
          </button>
        </div>
        {items.length === 0 ? (
          <div className="glass-panel rounded-3xl p-10 text-center text-sm text-[#3A0F34]/70">
            No notifications yet.
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((n) => (
              <div
                key={n.id}
                className={`rounded-2xl p-4 border flex items-start justify-between gap-4 ${
                  n.is_read
                    ? 'glass-panel text-[#3A0F34]/80'
                    : 'bg-[#3A0F34] border-[#EAAA00] text-[#DDE3E8] shadow-md'
                }`}
              >
                <div className="flex items-start gap-3">
                  <Bell className="w-4 h-4 mt-1 text-[#EAAA00] shrink-0" />
                  <div>
                    <div className="font-heading font-bold text-sm">{n.title}</div>
                    <p className={`text-xs mt-0.5 ${n.is_read ? 'text-[#3A0F34]/75' : 'text-[#DDE3E8]/85'}`}>
                      {n.message}
                    </p>
                    <div className={`text-[11px] mt-1 ${n.is_read ? 'text-[#3A0F34]/55' : 'text-[#DDE3E8]/60'}`}>
                      {new Date(n.created_at).toLocaleString()}
                    </div>
                  </div>
                </div>
                {!n.is_read && (
                  <button
                    type="button"
                    onClick={() => markRead(n.id)}
                    className="shrink-0 px-3 py-1 rounded-lg btn-marigold text-xs font-bold"
                  >
                    Mark read
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

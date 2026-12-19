import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Bell,
  BellOff,
  CheckCircle,
  Info,
  Package,
  RefreshCw,
  Truck,
  X,
} from 'lucide-react';
import CustomerHeader from './CustomerHeader';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { orderApi } from '../services/api';
import { customerNotificationApi } from '../services/customerApi';
import type { BackendNotificationResponse, Delivery } from '../types/api';
import { loadDemoDeliveries } from './customerDemoData';
import { formatDateTime, formatRelative, shortId } from './customerUtils';

interface PortalNotification {
  id: string;
  deliveryId?: string;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  tone: 'delivery' | 'alert' | 'system';
}

type NotificationFilter = 'ALL' | 'UNREAD';

function adaptNotification(
  notification: BackendNotificationResponse,
  deliveries: Map<string, Delivery>
): PortalNotification | null {
  // The notification service is not customer-scoped, so only notifications
  // linked to one of the authenticated customer's deliveries are displayed.
  if (!notification.deliveryId || !deliveries.has(notification.deliveryId)) {
    return null;
  }

  const template = (notification.templateName ?? '').toLowerCase();
  const channel = (notification.channel ?? '').toLowerCase();
  const tone: PortalNotification['tone'] =
    template.includes('alert') || channel.includes('push')
      ? 'alert'
      : template.includes('delivery') || template.includes('order')
        ? 'delivery'
        : 'system';

  return {
    id: String(notification.id),
    deliveryId: notification.deliveryId,
    title: notification.subject ?? 'Delivery update',
    message: notification.body ?? 'You have a new update for your delivery.',
    timestamp: notification.createdAt,
    read: notification.status === 'SENT' && Boolean(notification.sentAt),
    tone,
  };
}

function buildDemoNotifications(deliveries: Delivery[]): PortalNotification[] {
  return deliveries.map((delivery) => {
    const base = {
      id: `demo-${delivery.id}`,
      deliveryId: delivery.id,
      timestamp: delivery.updatedAt,
      read: delivery.status === 'DELIVERED' || delivery.status === 'CANCELLED',
      tone: 'delivery' as const,
    };

    switch (delivery.status) {
      case 'DELIVERED':
        return {
          ...base,
          title: 'Package delivered',
          message: `Your delivery to ${delivery.dropoffAddress} has been completed.`,
        };
      case 'CANCELLED':
        return {
          ...base,
          title: 'Delivery cancelled',
          message: `Delivery #${shortId(delivery.id)} was cancelled.`,
        };
      case 'IN_TRANSIT':
        return {
          ...base,
          title: 'Your package is on the way',
          message: `Delivery #${shortId(delivery.id)} is heading to ${delivery.dropoffAddress}.`,
        };
      case 'PICKED_UP':
        return {
          ...base,
          title: 'Package picked up',
          message: `Your package for #${shortId(delivery.id)} has been collected.`,
        };
      case 'ASSIGNED':
        return {
          ...base,
          title: 'Driver assigned',
          message: `A driver is on the way to collect delivery #${shortId(delivery.id)}.`,
        };
      case 'ASSIGNING':
        return {
          ...base,
          title: 'Finding a driver',
          message: `We are matching delivery #${shortId(delivery.id)} with a nearby driver.`,
        };
      default:
        return {
          ...base,
          title: 'Delivery created',
          message: `We received delivery #${shortId(delivery.id)} and will keep you posted.`,
        };
    }
  });
}

export default function CustomerNotifications() {
  const { isDemoMode } = useAuth();
  const { addToast } = useToast();

  const [notifications, setNotifications] = useState<PortalNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [usingDemo, setUsingDemo] = useState(false);
  const [filter, setFilter] = useState<NotificationFilter>('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    if (isDemoMode) {
      setNotifications(
        buildDemoNotifications(loadDemoDeliveries()).sort(
          (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
        )
      );
      setUsingDemo(true);
      setLoading(false);
      return;
    }

    try {
      const deliveriesRes = await orderApi.listDeliveries(0, 100);
      const deliveries = new Map((deliveriesRes.data.content ?? []).map((item) => [item.id, item]));
      const notificationsRes = await customerNotificationApi.list(0, 100);
      const scoped = (notificationsRes.data.content ?? [])
        .map((item) => adaptNotification(item, deliveries))
        .filter((item): item is PortalNotification => item !== null)
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

      setNotifications(scoped);
      setUsingDemo(false);
    } catch {
      setNotifications([]);
      setUsingDemo(false);
      setError("We couldn't load your notifications right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [isDemoMode]);

  useEffect(() => {
    void load();
  }, [load]);

  const unreadCount = notifications.filter((item) => !item.read).length;
  const visible = useMemo(
    () => (filter === 'UNREAD' ? notifications.filter((item) => !item.read) : notifications),
    [filter, notifications]
  );

  const markRead = async (notification: PortalNotification) => {
    if (notification.read) return;
    setBusyId(notification.id);

    if (usingDemo) {
      setNotifications((prev) =>
        prev.map((item) => (item.id === notification.id ? { ...item, read: true } : item))
      );
      setBusyId(null);
      return;
    }

    try {
      await customerNotificationApi.markRead(notification.id);
      setNotifications((prev) =>
        prev.map((item) => (item.id === notification.id ? { ...item, read: true } : item))
      );
    } catch {
      addToast('error', 'Could not mark this notification as read.');
    } finally {
      setBusyId(null);
    }
  };

  const markAllRead = async () => {
    if (unreadCount === 0) return;
    setBusyId('all');

    if (usingDemo) {
      setNotifications((prev) => prev.map((item) => ({ ...item, read: true })));
      setBusyId(null);
      return;
    }

    try {
      await customerNotificationApi.markAllRead();
      setNotifications((prev) => prev.map((item) => ({ ...item, read: true })));
      addToast('success', 'All notifications marked as read.');
    } catch {
      addToast('error', 'Could not mark all notifications as read.');
    } finally {
      setBusyId(null);
    }
  };

  const dismiss = async (notification: PortalNotification) => {
    setBusyId(notification.id);

    if (usingDemo) {
      setNotifications((prev) => prev.filter((item) => item.id !== notification.id));
      setBusyId(null);
      return;
    }

    try {
      await customerNotificationApi.dismiss(notification.id);
      setNotifications((prev) => prev.filter((item) => item.id !== notification.id));
    } catch {
      addToast('error', 'Could not dismiss this notification.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <CustomerHeader
        eyebrow="Notifications"
        title="Updates about your deliveries"
        subtitle="Status changes, assignment updates and delivery confirmations in one feed."
        actions={
          <>
            <button
              type="button"
              className="cp-btn cp-btn-secondary"
              onClick={() => void load()}
              disabled={loading}
            >
              <RefreshCw size={15} className={loading ? 'cp-spin' : undefined} aria-hidden="true" />
              Refresh
            </button>
            <button
              type="button"
              className="cp-btn cp-btn-primary"
              onClick={() => void markAllRead()}
              disabled={unreadCount === 0 || busyId === 'all'}
            >
              <CheckCircle size={15} aria-hidden="true" />
              Mark all read
            </button>
          </>
        }
      />

      {usingDemo && (
        <div className="cp-banner cp-banner-warn" role="status">
          <Info size={16} aria-hidden="true" />
          <span>
            <strong>Demo mode.</strong> These notifications are generated from sample deliveries.
            Read and dismiss actions only affect this browser session.
          </span>
        </div>
      )}

      {error && (
        <div className="cp-banner cp-banner-error" role="alert">
          <AlertCircle size={16} aria-hidden="true" />
          <span>{error}</span>
          <button type="button" className="cp-btn cp-btn-secondary cp-btn-sm" onClick={() => void load()}>
            Retry
          </button>
        </div>
      )}

      <section className="cp-card">
        <div className="cp-card-head cp-card-head-wrap">
          <div>
            <div className="cp-card-title">Inbox</div>
            <div className="cp-card-sub">
              {unreadCount === 0
                ? 'You are all caught up'
                : `${unreadCount} unread ${unreadCount === 1 ? 'notification' : 'notifications'}`}
            </div>
          </div>
          <div className="cp-filters cp-filters-inline" role="group" aria-label="Filter notifications">
            <button
              type="button"
              className={`cp-filter-chip${filter === 'ALL' ? ' active' : ''}`}
              onClick={() => setFilter('ALL')}
              aria-pressed={filter === 'ALL'}
            >
              All
            </button>
            <button
              type="button"
              className={`cp-filter-chip${filter === 'UNREAD' ? ' active' : ''}`}
              onClick={() => setFilter('UNREAD')}
              aria-pressed={filter === 'UNREAD'}
            >
              Unread {unreadCount > 0 ? `(${unreadCount})` : ''}
            </button>
          </div>
        </div>

        <div className="cp-card-body cp-card-body-flush">
          {loading ? (
            <div className="cp-stack cp-pad">
              {[0, 1, 2].map((item) => (
                <div className="cp-skeleton cp-skeleton-row" key={item} />
              ))}
            </div>
          ) : visible.length === 0 ? (
            <div className="cp-empty">
              <span className="cp-empty-icon">
                {filter === 'UNREAD' ? (
                  <BellOff size={22} aria-hidden="true" />
                ) : (
                  <Bell size={22} aria-hidden="true" />
                )}
              </span>
              <div className="cp-empty-title">
                {filter === 'UNREAD' ? 'No unread notifications' : 'No notifications yet'}
              </div>
              <p className="cp-empty-text">
                {filter === 'UNREAD'
                  ? 'You have read everything in your inbox.'
                  : 'Delivery updates will appear here as soon as your orders progress.'}
              </p>
              {filter === 'UNREAD' && (
                <div className="cp-empty-action">
                  <button
                    type="button"
                    className="cp-btn cp-btn-secondary cp-btn-sm"
                    onClick={() => setFilter('ALL')}
                  >
                    View all notifications
                  </button>
                </div>
              )}
            </div>
          ) : (
            <ul className="cp-notif-list">
              {visible.map((notification) => (
                <li
                  className={`cp-notif${notification.read ? ' cp-notif-read' : ''}`}
                  key={notification.id}
                >
                  <span className={`cp-notif-icon cp-notif-icon-${notification.tone}`}>
                    {notification.tone === 'alert' ? (
                      <AlertCircle size={17} aria-hidden="true" />
                    ) : notification.tone === 'delivery' ? (
                      <Truck size={17} aria-hidden="true" />
                    ) : (
                      <Info size={17} aria-hidden="true" />
                    )}
                  </span>

                  <div className="cp-notif-copy">
                    <div className="cp-notif-top">
                      <span className="cp-notif-title">{notification.title}</span>
                      {!notification.read && <span className="cp-unread-dot" aria-label="Unread" />}
                    </div>
                    <p className="cp-notif-message">{notification.message}</p>
                    <div className="cp-notif-meta">
                      <span title={formatDateTime(notification.timestamp)}>
                        {formatRelative(notification.timestamp)}
                      </span>
                      {notification.deliveryId && (
                        <>
                          <span aria-hidden="true">·</span>
                          <Link
                            className="cp-text-link"
                            to={`/tracking/${notification.deliveryId}`}
                          >
                            <Package size={12} aria-hidden="true" />
                            Track #{shortId(notification.deliveryId)}
                          </Link>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="cp-notif-actions">
                    {!notification.read && (
                      <button
                        type="button"
                        className="cp-btn cp-btn-ghost cp-btn-sm"
                        onClick={() => void markRead(notification)}
                        disabled={busyId === notification.id}
                      >
                        Mark read
                      </button>
                    )}
                    <button
                      type="button"
                      className="cp-icon-btn"
                      onClick={() => void dismiss(notification)}
                      disabled={busyId === notification.id}
                      aria-label="Dismiss notification"
                      title="Dismiss"
                    >
                      <X size={15} aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </>
  );
}

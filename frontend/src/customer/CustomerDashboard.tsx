import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle,
  Clock,
  Info,
  LifeBuoy,
  MapPin,
  Package,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Truck,
} from 'lucide-react';
import CustomerHeader from './CustomerHeader';
import CustomerStatusPill from './CustomerStatusPill';
import { useAuth } from '../context/AuthContext';
import { orderApi } from '../services/api';
import type { Delivery } from '../types/api';
import { loadDemoDeliveries } from './customerDemoData';
import {
  compactAddress,
  formatDate,
  formatRelative,
  getFirstName,
  getGreeting,
  isActiveStatus,
  shortId,
} from './customerUtils';

export default function CustomerDashboard() {
  const { user, isDemoMode } = useAuth();
  const navigate = useNavigate();

  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [usingDemo, setUsingDemo] = useState(false);
  const [trackingId, setTrackingId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    if (isDemoMode) {
      setDeliveries(loadDemoDeliveries());
      setUsingDemo(true);
      setLoading(false);
      return;
    }

    try {
      const res = await orderApi.listDeliveries(0, 100);
      setDeliveries(res.data.content ?? []);
      setUsingDemo(false);
    } catch {
      setDeliveries([]);
      setUsingDemo(false);
      setError("We couldn't load your deliveries right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [isDemoMode]);

  useEffect(() => {
    void load();
  }, [load]);

  const sorted = [...deliveries].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  const activeDeliveries = sorted.filter((delivery) => isActiveStatus(delivery.status));
  const completedDeliveries = sorted.filter((delivery) => delivery.status === 'DELIVERED');
  const recentDeliveries = sorted.slice(0, 5);
  const completionPercent =
    deliveries.length > 0 ? Math.round((completedDeliveries.length / deliveries.length) * 100) : 0;

  const handleTrack = (event: FormEvent) => {
    event.preventDefault();
    const id = trackingId.trim();
    if (id) navigate(`/tracking/${encodeURIComponent(id)}`);
  };

  return (
    <>
      <CustomerHeader
        eyebrow="Overview"
        title={`${getGreeting()}, ${getFirstName(user?.name)}`}
        subtitle="Track your packages, book a new delivery and keep an eye on everything in one place."
        actions={
          <button type="button" className="cp-btn cp-btn-secondary" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'cp-spin' : undefined} aria-hidden="true" />
            Refresh
          </button>
        }
      />

      {usingDemo && (
        <div className="cp-banner cp-banner-warn" role="status">
          <Info size={16} aria-hidden="true" />
          <span>
            <strong>Demo mode.</strong> These are sample deliveries for preview. Sign in through
            Keycloak to see your real data.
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

      <section className="cp-hero cp-animate">
        <div className="cp-hero-copy">
          <span className="cp-hero-badge">
            <Sparkles size={14} aria-hidden="true" />
            Your delivery hub
          </span>
          <h2 className="cp-hero-title">
            Send anything, <span>anywhere in the city.</span>
          </h2>
          <p className="cp-hero-text">
            Book a courier in a few taps, follow every milestone and get notified the moment your
            package arrives.
          </p>
          <div className="cp-hero-actions">
            <Link className="cp-btn cp-btn-primary cp-btn-lg" to="/deliveries/new">
              <Plus size={17} aria-hidden="true" />
              Create a delivery
            </Link>
            <Link className="cp-btn cp-btn-secondary cp-btn-lg" to="/deliveries">
              My deliveries
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="cp-hero-side">
          <div className="cp-quick-card">
            <div className="cp-quick-head">
              <span className="cp-quick-icon">
                <Search size={16} aria-hidden="true" />
              </span>
              <div>
                <div className="cp-quick-title">Track a delivery</div>
                <div className="cp-quick-sub">Enter the tracking ID from your confirmation</div>
              </div>
            </div>
            <form className="cp-quick-form" onSubmit={handleTrack}>
              <input
                className="cp-input"
                value={trackingId}
                onChange={(event) => setTrackingId(event.target.value)}
                placeholder="e.g. a1b2c3d4-…"
                aria-label="Tracking ID"
              />
              <button type="submit" className="cp-btn cp-btn-primary">
                Track
              </button>
            </form>
            <p className="cp-quick-hint">
              You can also tap <strong>Track</strong> on any delivery below.
            </p>
          </div>
        </div>
      </section>

      {loading && deliveries.length === 0 ? (
        <div className="cp-stats" aria-label="Loading delivery summary">
          {[0, 1, 2].map((item) => (
            <div className="cp-stat" key={item}>
              <div className="cp-skeleton cp-skeleton-icon" />
              <div className="cp-skeleton cp-skeleton-value" />
              <div className="cp-skeleton cp-skeleton-label" />
            </div>
          ))}
        </div>
      ) : (
        <section className="cp-stats" aria-label="Delivery summary">
          <StatCard
            tone="blue"
            icon={<Truck size={20} aria-hidden="true" />}
            value={activeDeliveries.length}
            label="Active deliveries"
            note="Currently in progress"
          />
          <StatCard
            tone="violet"
            icon={<Package size={20} aria-hidden="true" />}
            value={deliveries.length}
            label="Total deliveries"
            note="All time with your account"
          />
          <StatCard
            tone="green"
            icon={<CheckCircle size={20} aria-hidden="true" />}
            value={completedDeliveries.length}
            label="Completed"
            note="Successfully delivered"
          />
        </section>
      )}

      <div className="cp-dash-grid">
        <section className="cp-card">
          <div className="cp-card-head">
            <div>
              <div className="cp-card-title">Active deliveries</div>
              <div className="cp-card-sub">Packages that are on the move right now</div>
            </div>
            <Link className="cp-text-link" to="/deliveries">
              View all
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
          <div className="cp-card-body">
            {loading && deliveries.length === 0 ? (
              <div className="cp-stack">
                {[0, 1].map((item) => (
                  <div className="cp-skeleton cp-skeleton-row" key={item} />
                ))}
              </div>
            ) : activeDeliveries.length === 0 ? (
              <EmptyState
                icon={<Package size={22} aria-hidden="true" />}
                title="Nothing in transit yet"
                text="When you book a delivery, you'll be able to follow it here in real time."
                action={
                  <Link className="cp-btn cp-btn-primary cp-btn-sm" to="/deliveries/new">
                    <Plus size={14} aria-hidden="true" />
                    Create a delivery
                  </Link>
                }
              />
            ) : (
              <div className="cp-stack">
                {activeDeliveries.slice(0, 4).map((delivery) => (
                  <ActiveDeliveryCard key={delivery.id} delivery={delivery} />
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="cp-card cp-glance">
          <div className="cp-card-head">
            <div>
              <div className="cp-card-title">At a glance</div>
              <div className="cp-card-sub">Your delivery health</div>
            </div>
          </div>
          <div className="cp-card-body">
            <div className="cp-glance-row">
              <span>Completed</span>
              <strong>{completedDeliveries.length}</strong>
            </div>
            <div className="cp-glance-row">
              <span>In progress</span>
              <strong>{activeDeliveries.length}</strong>
            </div>
            <div className="cp-progress" aria-label={`${completionPercent}% of deliveries completed`}>
              <span style={{ width: `${completionPercent}%` }} />
            </div>
            <p className="cp-muted">
              {completionPercent}% of your deliveries have been completed successfully.
            </p>
            <Link className="cp-btn cp-btn-secondary cp-btn-block" to="/help">
              <LifeBuoy size={15} aria-hidden="true" />
              Need a hand?
            </Link>
          </div>
        </section>
      </div>

      <section className="cp-card">
        <div className="cp-card-head">
          <div>
            <div className="cp-card-title">Recent deliveries</div>
            <div className="cp-card-sub">Your latest five requests</div>
          </div>
          <Link className="cp-text-link" to="/deliveries">
            View all
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>
        <div className="cp-card-body cp-card-body-flush">
          {recentDeliveries.length === 0 ? (
            <EmptyState
              icon={<Package size={22} aria-hidden="true" />}
              title="No deliveries yet"
              text="Your delivery history will appear here after your first order."
              action={
                <Link className="cp-btn cp-btn-primary cp-btn-sm" to="/deliveries/new">
                  Book your first delivery
                </Link>
              }
            />
          ) : (
            <div className="cp-list">
              {recentDeliveries.map((delivery) => (
                <div className="cp-delivery-row" key={delivery.id}>
                  <div className="cp-delivery-main">
                    <div className="cp-delivery-top">
                      <span className="cp-delivery-id">#{shortId(delivery.id)}</span>
                      <CustomerStatusPill status={delivery.status} />
                    </div>
                    <div className="cp-route-inline">
                      <span>{compactAddress(delivery.pickupAddress, 34)}</span>
                      <ArrowRight size={13} aria-hidden="true" />
                      <span>{compactAddress(delivery.dropoffAddress, 34)}</span>
                    </div>
                    <div className="cp-delivery-meta">
                      <span>
                        <Package size={13} aria-hidden="true" />
                        {delivery.packageType}
                      </span>
                      <span>
                        <Clock size={13} aria-hidden="true" />
                        {formatDate(delivery.createdAt, 'MMM d, HH:mm')}
                      </span>
                    </div>
                  </div>
                  <div className="cp-delivery-actions">
                    <Link className="cp-btn cp-btn-secondary cp-btn-sm" to={`/tracking/${delivery.id}`}>
                      <MapPin size={14} aria-hidden="true" />
                      Track
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  );
}

interface StatCardProps {
  tone: 'blue' | 'violet' | 'green';
  icon: ReactNode;
  value: number;
  label: string;
  note: string;
}

function StatCard({ tone, icon, value, label, note }: StatCardProps) {
  return (
    <div className="cp-stat">
      <span className={`cp-stat-icon cp-tone-${tone}`}>{icon}</span>
      <div className="cp-stat-value">{value}</div>
      <div className="cp-stat-label">{label}</div>
      <div className="cp-stat-note">{note}</div>
    </div>
  );
}

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  text: string;
  action?: ReactNode;
}

function EmptyState({ icon, title, text, action }: EmptyStateProps) {
  return (
    <div className="cp-empty">
      <span className="cp-empty-icon">{icon}</span>
      <div className="cp-empty-title">{title}</div>
      <p className="cp-empty-text">{text}</p>
      {action && <div className="cp-empty-action">{action}</div>}
    </div>
  );
}

function ActiveDeliveryCard({ delivery }: { delivery: Delivery }) {
  return (
    <Link className="cp-active-card" to={`/tracking/${delivery.id}`}>
      <div className="cp-active-top">
        <CustomerStatusPill status={delivery.status} />
        <span className="cp-muted">{formatRelative(delivery.updatedAt)}</span>
      </div>
      <div className="cp-route">
        <div className="cp-route-point">
          <span className="cp-route-dot cp-route-dot-pickup" aria-hidden="true" />
          <span>{compactAddress(delivery.pickupAddress, 42)}</span>
        </div>
        <span className="cp-route-line" aria-hidden="true" />
        <div className="cp-route-point">
          <span className="cp-route-dot cp-route-dot-dropoff" aria-hidden="true" />
          <span>{compactAddress(delivery.dropoffAddress, 42)}</span>
        </div>
      </div>
      <div className="cp-active-bottom">
        <span>#{shortId(delivery.id)}</span>
        <span>
          {delivery.packageType} · {delivery.packageWeight} kg
        </span>
      </div>
    </Link>
  );
}

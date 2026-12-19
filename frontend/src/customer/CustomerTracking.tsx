import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle,
  Clock,
  Info,
  MapPin,
  Package,
  Phone,
  RefreshCw,
  Search,
  Shield,
  Truck,
  User,
  XCircle,
} from 'lucide-react';
import CustomerHeader from './CustomerHeader';
import CustomerStatusPill from './CustomerStatusPill';
import { MapView } from '../components/MapView';
import { useAuth } from '../context/AuthContext';
import { driverApi, orderApi } from '../services/api';
import type { Delivery, Driver } from '../types/api';
import { getDemoDelivery, loadDemoDeliveries } from './customerDemoData';
import {
  TRACKING_STEPS,
  canCancelStatus,
  compactAddress,
  formatDateTime,
  formatRelative,
  shortId,
  statusDescription,
  statusLabel,
  trackingStepIndex,
} from './customerUtils';

export default function CustomerTracking() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { isDemoMode } = useAuth();

  const [searchId, setSearchId] = useState(id ?? '');
  const [delivery, setDelivery] = useState<Delivery | null>(null);
  const [driver, setDriver] = useState<Driver | null>(null);
  const [recent, setRecent] = useState<Delivery[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [usingDemo, setUsingDemo] = useState(false);

  const loadRecent = useCallback(async () => {
    if (isDemoMode) {
      setRecent(loadDemoDeliveries().slice(0, 5));
      return;
    }
    try {
      const res = await orderApi.listDeliveries(0, 5);
      setRecent(res.data.content ?? []);
    } catch {
      setRecent([]);
    }
  }, [isDemoMode]);

  const loadDelivery = useCallback(
    async (deliveryId: string) => {
      setLoading(true);
      setError(null);
      setNotFound(false);
      setDriver(null);
      setDelivery(null);

      if (isDemoMode) {
        const demo = getDemoDelivery(deliveryId);
        setUsingDemo(true);
        if (!demo) {
          setNotFound(true);
        } else {
          setDelivery(demo);
        }
        setLoading(false);
        return;
      }

      try {
        const res = await orderApi.getDelivery(deliveryId);
        setDelivery(res.data);
        setUsingDemo(false);

        if (res.data.driverId) {
          try {
            const driverRes = await driverApi.getDriver(res.data.driverId);
            setDriver(driverRes.data);
          } catch {
            // Driver details are a presentation bonus; delivery tracking still works.
            setDriver(null);
          }
        }
      } catch {
        setError("We couldn't load this delivery. Check the tracking ID and try again.");
      } finally {
        setLoading(false);
      }
    },
    [isDemoMode]
  );

  useEffect(() => {
    if (id) {
      setSearchId(id);
      void loadDelivery(id);
    } else {
      setDelivery(null);
      setDriver(null);
      setError(null);
      setNotFound(false);
      void loadRecent();
    }
  }, [id, loadDelivery, loadRecent]);

  const handleSearch = (event: FormEvent) => {
    event.preventDefault();
    const value = searchId.trim();
    if (value) navigate(`/tracking/${encodeURIComponent(value)}`);
  };

  if (!id) {
    return (
      <>
        <CustomerHeader
          eyebrow="Track delivery"
          title="Where is my package?"
          subtitle="Enter the delivery ID from your confirmation to see its current status and timeline."
        />

        {isDemoMode && (
          <div className="cp-banner cp-banner-warn" role="status">
            <Info size={16} aria-hidden="true" />
            <span>
              <strong>Demo mode.</strong> Use one of the sample tracking IDs below. Real tracking
              IDs come from the order service after Keycloak sign-in.
            </span>
          </div>
        )}

        <section className="cp-card cp-track-search-card">
          <div className="cp-card-body">
            <form className="cp-track-search" onSubmit={handleSearch}>
              <div className="cp-track-search-field">
                <Search size={17} aria-hidden="true" />
                <input
                  className="cp-input"
                  value={searchId}
                  onChange={(event) => setSearchId(event.target.value)}
                  placeholder="Paste your tracking ID"
                  aria-label="Tracking ID"
                />
              </div>
              <button type="submit" className="cp-btn cp-btn-primary">
                Track delivery
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            </form>
            <p className="cp-hint">
              Tip: open <Link className="cp-text-link" to="/deliveries">My Deliveries</Link> and tap
              Track on any order.
            </p>
          </div>
        </section>

        <section className="cp-card">
          <div className="cp-card-head">
            <div>
              <div className="cp-card-title">Recent deliveries</div>
              <div className="cp-card-sub">Quick access to your latest orders</div>
            </div>
            <Link className="cp-text-link" to="/deliveries">
              View all
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
          <div className="cp-card-body cp-card-body-flush">
            {recent.length === 0 ? (
              <div className="cp-empty">
                <span className="cp-empty-icon">
                  <Truck size={22} aria-hidden="true" />
                </span>
                <div className="cp-empty-title">Nothing to track yet</div>
                <p className="cp-empty-text">
                  Create a delivery and its tracking information will appear here.
                </p>
                <div className="cp-empty-action">
                  <Link className="cp-btn cp-btn-primary cp-btn-sm" to="/deliveries/new">
                    Create a delivery
                  </Link>
                </div>
              </div>
            ) : (
              <div className="cp-list">
                {recent.map((item) => (
                  <Link className="cp-track-recent" key={item.id} to={`/tracking/${item.id}`}>
                    <div>
                      <div className="cp-delivery-ident">
                        <span className="cp-delivery-id">#{shortId(item.id)}</span>
                        <CustomerStatusPill status={item.status} />
                      </div>
                      <div className="cp-route-inline">
                        <span>{compactAddress(item.pickupAddress, 32)}</span>
                        <ArrowRight size={13} aria-hidden="true" />
                        <span>{compactAddress(item.dropoffAddress, 32)}</span>
                      </div>
                    </div>
                    <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>
      </>
    );
  }

  if (loading) {
    return (
      <>
        <CustomerHeader
          eyebrow="Track delivery"
          title="Loading your delivery"
          subtitle={`Tracking ID ${shortId(id)}`}
          backTo="/deliveries"
          backLabel="Back to deliveries"
        />
        <div className="cp-card">
          <div className="cp-card-body cp-stack">
            <div className="cp-skeleton cp-skeleton-row" />
            <div className="cp-skeleton cp-skeleton-block" />
            <div className="cp-skeleton cp-skeleton-row" />
          </div>
        </div>
      </>
    );
  }

  if (notFound || !delivery) {
    return (
      <>
        <CustomerHeader
          eyebrow="Track delivery"
          title="Tracking ID not found"
          subtitle={`We couldn't find a delivery for ${shortId(id)}.`}
          backTo="/deliveries"
          backLabel="Back to deliveries"
        />
        {error && (
          <div className="cp-banner cp-banner-error" role="alert">
            <AlertCircle size={16} aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
        <div className="cp-card">
          <div className="cp-empty">
            <span className="cp-empty-icon">
              <XCircle size={22} aria-hidden="true" />
            </span>
            <div className="cp-empty-title">This delivery could not be loaded</div>
            <p className="cp-empty-text">
              {isDemoMode
                ? 'Demo mode only includes sample deliveries. Try one from My Deliveries.'
                : 'The delivery may not exist, or it may not belong to your account.'}
            </p>
            <div className="cp-empty-action">
              <Link className="cp-btn cp-btn-primary cp-btn-sm" to="/deliveries">
                Go to My Deliveries
              </Link>
            </div>
          </div>
        </div>
      </>
    );
  }

  const stepIndex = trackingStepIndex(delivery.status);
  const cancelled = delivery.status === 'CANCELLED';
  const delivered = delivery.status === 'DELIVERED';
  const hasPickupCoords =
    Number.isFinite(delivery.pickupLatitude) && Number.isFinite(delivery.pickupLongitude);
  const hasDropoffCoords =
    Number.isFinite(delivery.dropoffLatitude) && Number.isFinite(delivery.dropoffLongitude);

  return (
    <>
      <CustomerHeader
        eyebrow={`Tracking ${shortId(delivery.id)}`}
        title={statusLabel(delivery.status)}
        subtitle={statusDescription(delivery.status)}
        backTo="/deliveries"
        backLabel="Back to deliveries"
        actions={
          <button
            type="button"
            className="cp-btn cp-btn-secondary"
            onClick={() => void loadDelivery(delivery.id)}
            disabled={loading}
          >
            <RefreshCw size={15} aria-hidden="true" />
            Refresh
          </button>
        }
      />

      {usingDemo && (
        <div className="cp-banner cp-banner-warn" role="status">
          <Info size={16} aria-hidden="true" />
          <span>
            <strong>Demo mode.</strong> This is sample delivery data. No live driver location is
            shown.
          </span>
        </div>
      )}

      {delivered && (
        <div className="cp-banner cp-banner-success" role="status">
          <CheckCircle size={16} aria-hidden="true" />
          <span>Delivered successfully. Thank you for using DeliveryHub.</span>
        </div>
      )}

      {cancelled && (
        <div className="cp-banner cp-banner-error" role="status">
          <XCircle size={16} aria-hidden="true" />
          <span>This delivery was cancelled and will not be completed.</span>
        </div>
      )}

      <div className="cp-track-grid">
        <section className="cp-card">
          <div className="cp-card-head">
            <div>
              <div className="cp-card-title">Status timeline</div>
              <div className="cp-card-sub">Updated {formatRelative(delivery.updatedAt)}</div>
            </div>
            <CustomerStatusPill status={delivery.status} />
          </div>
          <div className="cp-card-body">
            {cancelled ? (
              <div className="cp-cancel-state">
                <span className="cp-cancel-icon">
                  <XCircle size={20} aria-hidden="true" />
                </span>
                <div>
                  <div className="cp-cancel-title">Delivery cancelled</div>
                  <p className="cp-muted">
                    This order was cancelled before completion. You can create a new delivery any
                    time.
                  </p>
                  <Link className="cp-btn cp-btn-primary cp-btn-sm" to="/deliveries/new">
                    Create a new delivery
                  </Link>
                </div>
              </div>
            ) : (
              <ol className="cp-timeline">
                {TRACKING_STEPS.map((status, index) => {
                  const state =
                    index < stepIndex || delivered
                      ? 'done'
                      : index === stepIndex
                        ? 'current'
                        : 'todo';
                  return (
                    <li className={`cp-timeline-item cp-timeline-${state}`} key={status}>
                      <span className="cp-timeline-marker" aria-hidden="true">
                        {state === 'done' ? <CheckCircle size={14} /> : <span />}
                      </span>
                      <span className="cp-timeline-copy">
                        <span className="cp-timeline-label">{statusLabel(status)}</span>
                        <span className="cp-timeline-text">{statusDescription(status)}</span>
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        </section>

        <aside className="cp-track-side">
          <section className="cp-card">
            <div className="cp-card-head">
              <div className="cp-card-title">Delivery details</div>
            </div>
            <div className="cp-card-body">
              <div className="cp-detail-row">
                <span>Delivery ID</span>
                <strong className="cp-mono">{shortId(delivery.id)}</strong>
              </div>
              <div className="cp-detail-row">
                <span>Package</span>
                <strong>{delivery.packageType}</strong>
              </div>
              <div className="cp-detail-row">
                <span>Weight</span>
                <strong>{delivery.packageWeight} kg</strong>
              </div>
              <div className="cp-detail-row">
                <span>Created</span>
                <strong>{formatDateTime(delivery.createdAt)}</strong>
              </div>
              <div className="cp-detail-row">
                <span>Last update</span>
                <strong>{formatDateTime(delivery.updatedAt)}</strong>
              </div>
              {canCancelStatus(delivery.status) && (
                <Link className="cp-btn cp-btn-secondary cp-btn-block" to="/deliveries">
                  Manage or cancel in My Deliveries
                </Link>
              )}
            </div>
          </section>

          <section className="cp-card">
            <div className="cp-card-head">
              <div className="cp-card-title">Your driver</div>
            </div>
            <div className="cp-card-body">
              {driver ? (
                <div className="cp-driver">
                  <span className="cp-driver-avatar" aria-hidden="true">
                    {driver.name?.charAt(0).toUpperCase() || <User size={18} />}
                  </span>
                  <div className="cp-driver-copy">
                    <div className="cp-driver-name">{driver.name}</div>
                    <div className="cp-driver-meta">
                      {driver.vehicleType}
                      {driver.licensePlate ? ` · ${driver.licensePlate}` : ''}
                      {typeof driver.rating === 'number' ? ` · ★ ${driver.rating.toFixed(1)}` : ''}
                    </div>
                    {driver.phone && (
                      <div className="cp-driver-contact">
                        <Phone size={13} aria-hidden="true" />
                        {driver.phone}
                      </div>
                    )}
                  </div>
                </div>
              ) : delivery.driverId ? (
                <div className="cp-driver">
                  <span className="cp-driver-avatar" aria-hidden="true">
                    <Truck size={18} />
                  </span>
                  <div className="cp-driver-copy">
                    <div className="cp-driver-name">Driver assigned</div>
                    <div className="cp-driver-meta">
                      Driver details are provided by the driver service and may be unavailable
                      right now.
                    </div>
                  </div>
                </div>
              ) : (
                <div className="cp-driver">
                  <span className="cp-driver-avatar" aria-hidden="true">
                    <User size={18} />
                  </span>
                  <div className="cp-driver-copy">
                    <div className="cp-driver-name">No driver yet</div>
                    <div className="cp-driver-meta">
                      Dispatch will assign a driver as soon as one is available.
                    </div>
                  </div>
                </div>
              )}
              <p className="cp-hint cp-hint-spaced">
                <Shield size={13} aria-hidden="true" />
                The delivery API does not expose a live driver location, so no position is shown.
              </p>
            </div>
          </section>
        </aside>
      </div>

      <section className="cp-card">
        <div className="cp-card-head">
          <div>
            <div className="cp-card-title">Route</div>
            <div className="cp-card-sub">Pickup and destination for this delivery</div>
          </div>
        </div>
        <div className="cp-card-body">
          <div className="cp-route-block">
            <div className="cp-route-point">
              <span className="cp-route-dot cp-route-dot-pickup" aria-hidden="true" />
              <span className="cp-route-label">
                <span className="cp-route-caption">Pickup</span>
                {delivery.pickupAddress}
              </span>
            </div>
            <span className="cp-route-line" aria-hidden="true" />
            <div className="cp-route-point">
              <span className="cp-route-dot cp-route-dot-dropoff" aria-hidden="true" />
              <span className="cp-route-label">
                <span className="cp-route-caption">Drop-off</span>
                {delivery.dropoffAddress}
              </span>
            </div>
          </div>

          {hasPickupCoords && hasDropoffCoords ? (
            <div className="cp-map">
              <MapView
                key={delivery.id}
                pickup={{
                  lat: delivery.pickupLatitude,
                  lng: delivery.pickupLongitude,
                  address: delivery.pickupAddress,
                }}
                dropoff={{
                  lat: delivery.dropoffLatitude,
                  lng: delivery.dropoffLongitude,
                  address: delivery.dropoffAddress,
                }}
                height="330px"
              />
            </div>
          ) : (
            <div className="cp-map-placeholder">
              <MapPin size={20} aria-hidden="true" />
              <span>Map coordinates are not available for this delivery.</span>
            </div>
          )}

          <p className="cp-hint cp-hint-spaced">
            <Info size={13} aria-hidden="true" />
            The map shows the pickup and destination only. Live vehicle location is not provided
            by the existing APIs.
          </p>
        </div>
      </section>

      <div className="cp-track-bottom">
        <span className="cp-muted">
          <Clock size={14} aria-hidden="true" />
          Last status update {formatRelative(delivery.updatedAt)}
        </span>
        <div className="cp-row-actions">
          <Link className="cp-btn cp-btn-secondary cp-btn-sm" to="/deliveries">
            <Package size={14} aria-hidden="true" />
            My deliveries
          </Link>
          <Link className="cp-btn cp-btn-ghost cp-btn-sm" to="/help">
            Need help?
          </Link>
        </div>
      </div>
    </>
  );
}

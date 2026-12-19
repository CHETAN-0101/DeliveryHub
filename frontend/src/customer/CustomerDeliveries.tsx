import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Clock,
  Info,
  MapPin,
  Package,
  Plus,
  RefreshCw,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import CustomerHeader from './CustomerHeader';
import CustomerStatusPill from './CustomerStatusPill';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { orderApi } from '../services/api';
import type { Delivery } from '../types/api';
import { loadDemoDeliveries, updateDemoDeliveryStatus } from './customerDemoData';
import {
  ACTIVE_STATUSES,
  canCancelStatus,
  compactAddress,
  formatDate,
  isActiveStatus,
  shortId,
  statusShortLabel,
} from './customerUtils';

type FilterKey = 'ALL' | 'ACTIVE' | 'DELIVERED' | 'CANCELLED';

const FILTERS: Array<{ key: FilterKey; label: string }> = [
  { key: 'ALL', label: 'All' },
  { key: 'ACTIVE', label: 'In progress' },
  { key: 'DELIVERED', label: 'Delivered' },
  { key: 'CANCELLED', label: 'Cancelled' },
];

const PAGE_SIZE = 6;

export default function CustomerDeliveries() {
  const { isDemoMode } = useAuth();
  const { addToast } = useToast();

  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [usingDemo, setUsingDemo] = useState(false);

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterKey>('ALL');
  const [page, setPage] = useState(1);

  const [cancelTarget, setCancelTarget] = useState<Delivery | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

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

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();

    return [...deliveries]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .filter((delivery) => {
        if (filter === 'ACTIVE' && !isActiveStatus(delivery.status)) return false;
        if (filter === 'DELIVERED' && delivery.status !== 'DELIVERED') return false;
        if (filter === 'CANCELLED' && delivery.status !== 'CANCELLED') return false;
        if (!term) return true;

        return [
          delivery.id,
          delivery.pickupAddress,
          delivery.dropoffAddress,
          delivery.packageType,
          statusShortLabel(delivery.status),
        ]
          .join(' ')
          .toLowerCase()
          .includes(term);
      });
  }, [deliveries, filter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * PAGE_SIZE;
  const visible = filtered.slice(startIndex, startIndex + PAGE_SIZE);

  const openCancel = (delivery: Delivery) => {
    setCancelTarget(delivery);
    setCancelReason('');
    setCancelError(null);
  };

  const closeCancel = () => {
    if (cancelling) return;
    setCancelTarget(null);
    setCancelReason('');
    setCancelError(null);
  };

  const submitCancel = async () => {
    if (!cancelTarget) return;

    const reason = cancelReason.trim();
    if (!reason) {
      setCancelError('Please tell us why you are cancelling this delivery.');
      return;
    }

    setCancelling(true);
    setCancelError(null);

    if (isDemoMode) {
      updateDemoDeliveryStatus(cancelTarget.id, 'CANCELLED');
      setDeliveries(loadDemoDeliveries());
      addToast('success', 'Demo delivery cancelled.');
      setCancelling(false);
      setCancelTarget(null);
      return;
    }

    try {
      const res = await orderApi.cancelDelivery(cancelTarget.id, { reason });
      const updated = res.data;
      setDeliveries((prev) =>
        prev.map((delivery) => (delivery.id === updated.id ? updated : delivery))
      );
      addToast('success', 'Your delivery has been cancelled.');
      setCancelTarget(null);
    } catch {
      setCancelError('Cancellation failed. The delivery may no longer be cancellable.');
    } finally {
      setCancelling(false);
    }
  };

  const activeCount = deliveries.filter((delivery) => isActiveStatus(delivery.status)).length;

  return (
    <>
      <CustomerHeader
        eyebrow="My deliveries"
        title="Every delivery, in one place"
        subtitle="Search your history, follow active packages and cancel a request while it is still in progress."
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
            <Link className="cp-btn cp-btn-primary" to="/deliveries/new">
              <Plus size={16} aria-hidden="true" />
              New delivery
            </Link>
          </>
        }
      />

      {usingDemo && (
        <div className="cp-banner cp-banner-warn" role="status">
          <Info size={16} aria-hidden="true" />
          <span>
            <strong>Demo mode.</strong> Sample deliveries are shown for preview. Sign in through
            Keycloak to see your real delivery history.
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
            <div className="cp-card-title">Delivery history</div>
            <div className="cp-card-sub">
              {filtered.length} {filtered.length === 1 ? 'delivery' : 'deliveries'} found
              {activeCount > 0 ? ` · ${activeCount} in progress` : ''}
            </div>
          </div>
          <div className="cp-search">
            <Search size={15} aria-hidden="true" />
            <input
              className="cp-search-input"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search by ID, address or package"
              aria-label="Search deliveries"
            />
            {search && (
              <button
                type="button"
                className="cp-search-clear"
                onClick={() => {
                  setSearch('');
                  setPage(1);
                }}
                aria-label="Clear search"
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <div className="cp-filters" role="group" aria-label="Filter deliveries by status">
          {FILTERS.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`cp-filter-chip${filter === item.key ? ' active' : ''}`}
              onClick={() => {
                setFilter(item.key);
                setPage(1);
              }}
              aria-pressed={filter === item.key}
            >
              {item.label}
            </button>
          ))}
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
                <Package size={22} aria-hidden="true" />
              </span>
              <div className="cp-empty-title">
                {deliveries.length === 0 ? 'No deliveries yet' : 'No matching deliveries'}
              </div>
              <p className="cp-empty-text">
                {deliveries.length === 0
                  ? 'Book your first delivery and it will appear here with live status updates.'
                  : 'Try a different search term or status filter.'}
              </p>
              <div className="cp-empty-action">
                {deliveries.length === 0 ? (
                  <Link className="cp-btn cp-btn-primary cp-btn-sm" to="/deliveries/new">
                    <Plus size={14} aria-hidden="true" />
                    Create a delivery
                  </Link>
                ) : (
                  <button
                    type="button"
                    className="cp-btn cp-btn-secondary cp-btn-sm"
                    onClick={() => {
                      setSearch('');
                      setFilter('ALL');
                      setPage(1);
                    }}
                  >
                    Clear filters
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="cp-list">
              {visible.map((delivery) => (
                <DeliveryRow
                  key={delivery.id}
                  delivery={delivery}
                  onCancel={() => openCancel(delivery)}
                />
              ))}
            </div>
          )}
        </div>

        {filtered.length > PAGE_SIZE && (
          <div className="cp-pagination">
            <span className="cp-muted">
              Showing {startIndex + 1}–{Math.min(startIndex + PAGE_SIZE, filtered.length)} of{' '}
              {filtered.length}
            </span>
            <div className="cp-pagination-controls">
              <button
                type="button"
                className="cp-page-btn"
                onClick={() => setPage(Math.max(1, currentPage - 1))}
                disabled={currentPage === 1}
                aria-label="Previous page"
              >
                <ChevronLeft size={15} aria-hidden="true" />
              </button>
              {Array.from({ length: totalPages }, (_, index) => index + 1).map((pageNumber) => (
                <button
                  key={pageNumber}
                  type="button"
                  className={`cp-page-btn${pageNumber === currentPage ? ' active' : ''}`}
                  onClick={() => setPage(pageNumber)}
                  aria-current={pageNumber === currentPage ? 'page' : undefined}
                >
                  {pageNumber}
                </button>
              ))}
              <button
                type="button"
                className="cp-page-btn"
                onClick={() => setPage(Math.min(totalPages, currentPage + 1))}
                disabled={currentPage === totalPages}
                aria-label="Next page"
              >
                <ChevronRight size={15} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </section>

      {cancelTarget && (
        <div className="cp-modal-backdrop" role="presentation" onClick={closeCancel}>
          <div
            className="cp-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cp-cancel-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="cp-modal-head">
              <div>
                <div className="cp-modal-title" id="cp-cancel-title">
                  Cancel delivery
                </div>
                <div className="cp-modal-sub">
                  #{shortId(cancelTarget.id)} · {compactAddress(cancelTarget.dropoffAddress, 40)}
                </div>
              </div>
              <button
                type="button"
                className="cp-icon-btn"
                onClick={closeCancel}
                aria-label="Close"
                disabled={cancelling}
              >
                <X size={17} aria-hidden="true" />
              </button>
            </div>

            <div className="cp-modal-body">
              {cancelError && (
                <div className="cp-inline-error" role="alert">
                  <AlertCircle size={15} aria-hidden="true" />
                  <span>{cancelError}</span>
                </div>
              )}
              <label className="cp-field">
                <span className="cp-label">Reason for cancelling</span>
                <textarea
                  className="cp-textarea"
                  value={cancelReason}
                  onChange={(event) => setCancelReason(event.target.value)}
                  rows={3}
                  maxLength={500}
                  placeholder="Let us know why this delivery is no longer needed"
                />
                <span className="cp-hint">{cancelReason.length}/500 characters</span>
              </label>
              <p className="cp-muted cp-small">
                Cancellation is only possible while the delivery has not been completed or
                cancelled already.
              </p>
            </div>

            <div className="cp-modal-actions">
              <button
                type="button"
                className="cp-btn cp-btn-secondary"
                onClick={closeCancel}
                disabled={cancelling}
              >
                Keep delivery
              </button>
              <button
                type="button"
                className="cp-btn cp-btn-danger"
                onClick={() => void submitCancel()}
                disabled={cancelling}
              >
                <XCircle size={15} aria-hidden="true" />
                {cancelling ? 'Cancelling…' : 'Cancel delivery'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function DeliveryRow({ delivery, onCancel }: { delivery: Delivery; onCancel: () => void }) {
  const cancellable = canCancelStatus(delivery.status);
  const active = ACTIVE_STATUSES.includes(delivery.status);

  return (
    <article className={`cp-delivery-card${active ? ' cp-delivery-card-active' : ''}`}>
      <div className="cp-delivery-card-head">
        <div className="cp-delivery-ident">
          <span className="cp-delivery-id">#{shortId(delivery.id)}</span>
          <CustomerStatusPill status={delivery.status} />
        </div>
        <span className="cp-delivery-date">
          <Clock size={13} aria-hidden="true" />
          {formatDate(delivery.createdAt, 'MMM d, yyyy · HH:mm')}
        </span>
      </div>

      <div className="cp-delivery-route">
        <div className="cp-route-point">
          <span className="cp-route-dot cp-route-dot-pickup" aria-hidden="true" />
          <span className="cp-route-label">
            <span className="cp-route-caption">Pickup</span>
            {compactAddress(delivery.pickupAddress, 64)}
          </span>
        </div>
        <span className="cp-route-line" aria-hidden="true" />
        <div className="cp-route-point">
          <span className="cp-route-dot cp-route-dot-dropoff" aria-hidden="true" />
          <span className="cp-route-label">
            <span className="cp-route-caption">Drop-off</span>
            {compactAddress(delivery.dropoffAddress, 64)}
          </span>
        </div>
      </div>

      <div className="cp-delivery-card-foot">
        <div className="cp-delivery-tags">
          <span className="cp-tag">
            <Package size={13} aria-hidden="true" />
            {delivery.packageType}
          </span>
          <span className="cp-tag">{delivery.packageWeight} kg</span>
        </div>
        <div className="cp-delivery-actions">
          <Link className="cp-btn cp-btn-secondary cp-btn-sm" to={`/tracking/${delivery.id}`}>
            <MapPin size={14} aria-hidden="true" />
            Track
          </Link>
          {cancellable && (
            <button type="button" className="cp-btn cp-btn-ghost cp-btn-sm" onClick={onCancel}>
              <XCircle size={14} aria-hidden="true" />
              Cancel
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

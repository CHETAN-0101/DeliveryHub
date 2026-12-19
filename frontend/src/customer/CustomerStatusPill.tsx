import type { DeliveryStatus } from '../types/api';
import { statusShortLabel } from './customerUtils';

interface CustomerStatusPillProps {
  status: DeliveryStatus;
  withDot?: boolean;
}

/**
 * Light-theme status pill used across the customer portal. Kept separate from
 * the shared `StatusBadge` so the dark admin theme remains untouched.
 */
export default function CustomerStatusPill({ status, withDot = true }: CustomerStatusPillProps) {
  return (
    <span className={`cp-pill cp-pill-${status.toLowerCase()}`}>
      {withDot && <span className="cp-pill-dot" aria-hidden="true" />}
      {statusShortLabel(status)}
    </span>
  );
}

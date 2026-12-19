import { format, formatDistanceToNow } from 'date-fns';
import type { DeliveryStatus } from '../types/api';

/**
 * Delivery statuses that represent an in-flight delivery. These are used for
 * customer-facing "active" metrics and filters. Terminal states are excluded.
 */
export const ACTIVE_STATUSES: DeliveryStatus[] = [
  'CREATED',
  'ASSIGNING',
  'ASSIGNED',
  'PICKED_UP',
  'IN_TRANSIT',
];

/** Ordered lifecycle used by the tracking timeline (cancellation is separate). */
export const TRACKING_STEPS: DeliveryStatus[] = [
  'CREATED',
  'ASSIGNING',
  'ASSIGNED',
  'PICKED_UP',
  'IN_TRANSIT',
  'DELIVERED',
];

export const STATUS_META: Record<
  DeliveryStatus,
  { label: string; short: string; description: string }
> = {
  CREATED: {
    label: 'Order created',
    short: 'Created',
    description: 'We have received your delivery request.',
  },
  ASSIGNING: {
    label: 'Finding a driver',
    short: 'Assigning',
    description: 'We are matching your delivery with a nearby driver.',
  },
  ASSIGNED: {
    label: 'Driver assigned',
    short: 'Assigned',
    description: 'A driver has been assigned and will pick up your package.',
  },
  PICKED_UP: {
    label: 'Picked up',
    short: 'Picked up',
    description: 'Your package has been picked up by the driver.',
  },
  IN_TRANSIT: {
    label: 'On the way',
    short: 'In transit',
    description: 'Your package is on its way to the destination.',
  },
  DELIVERED: {
    label: 'Delivered',
    short: 'Delivered',
    description: 'Your package has been delivered.',
  },
  CANCELLED: {
    label: 'Cancelled',
    short: 'Cancelled',
    description: 'This delivery was cancelled.',
  },
};

export function isActiveStatus(status: DeliveryStatus): boolean {
  return ACTIVE_STATUSES.includes(status);
}

/** Mirrors the backend rule: any non-terminal delivery can be cancelled. */
export function canCancelStatus(status: DeliveryStatus): boolean {
  return status !== 'DELIVERED' && status !== 'CANCELLED';
}

export function statusLabel(status: DeliveryStatus): string {
  return STATUS_META[status]?.label ?? status;
}

export function statusShortLabel(status: DeliveryStatus): string {
  return STATUS_META[status]?.short ?? status;
}

export function statusDescription(status: DeliveryStatus): string {
  return STATUS_META[status]?.description ?? '';
}

export function trackingStepIndex(status: DeliveryStatus): number {
  return TRACKING_STEPS.indexOf(status);
}

export function shortId(id: string): string {
  if (!id) return '—';
  return id.length > 10 ? `${id.slice(0, 8)}…` : id;
}

export function formatDate(iso: string | null | undefined, pattern = 'MMM d, yyyy'): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return format(date, pattern);
}

export function formatDateTime(iso: string | null | undefined): string {
  return formatDate(iso, 'MMM d, yyyy · HH:mm');
}

export function formatRelative(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return formatDistanceToNow(date, { addSuffix: true });
}

export function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function getFirstName(name: string | undefined): string {
  if (!name) return 'there';
  const trimmed = name.trim();
  if (!trimmed) return 'there';
  return trimmed.split(/\s+/)[0];
}

/** Turns an address into a compact single-line label. */
export function compactAddress(address: string, max = 48): string {
  if (!address) return '—';
  if (address.length <= max) return address;
  return `${address.slice(0, max - 1)}…`;
}

import type { Delivery, DeliveryStatus } from '../types/api';

/**
 * Demo-only data for the customer portal.
 *
 * These records are used *only* when the app is running in demo mode (the
 * Keycloak/backend is unreachable). They are clearly labelled in the UI and
 * are never used to replace or fake real API responses.
 */
const STORAGE_KEY = 'cp_demo_deliveries_v1';
const DEMO_CUSTOMER_ID = 'customer-001';

const hoursAgo = (hours: number) =>
  new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();

function buildDefaults(): Delivery[] {
  const samples: Array<Omit<Delivery, 'customerId' | 'createdAt' | 'updatedAt'> & { hoursAgo: number }> = [
    {
      id: '6f1a2b3c-1111-4aaa-8bbb-000000000001',
      pickupAddress: '123 Main St, New York, NY',
      pickupLatitude: 40.7128,
      pickupLongitude: -74.006,
      dropoffAddress: '456 Broadway, New York, NY',
      dropoffLatitude: 40.7589,
      dropoffLongitude: -73.9851,
      packageType: 'DOCUMENTS',
      packageWeight: 0.5,
      status: 'IN_TRANSIT',
      driverId: 'd1000000-0000-4000-8000-000000000001',
      hoursAgo: 2,
    },
    {
      id: '8d4e5f60-2222-4aaa-8bbb-000000000002',
      pickupAddress: '789 Oak Ave, Brooklyn, NY',
      pickupLatitude: 40.6782,
      pickupLongitude: -73.9442,
      dropoffAddress: '101 Times Sq, New York, NY',
      dropoffLatitude: 40.758,
      dropoffLongitude: -73.9855,
      packageType: 'ELECTRONICS',
      packageWeight: 1.2,
      status: 'ASSIGNING',
      driverId: null,
      hoursAgo: 1,
    },
    {
      id: '3c7d9e10-3333-4aaa-8bbb-000000000003',
      pickupAddress: '321 River Rd, Manhattan, NY',
      pickupLatitude: 40.7614,
      pickupLongitude: -73.9776,
      dropoffAddress: '99 Wall St, New York, NY',
      dropoffLatitude: 40.7069,
      dropoffLongitude: -74.0113,
      packageType: 'FRAGILE',
      packageWeight: 2.4,
      status: 'DELIVERED',
      driverId: 'd1000000-0000-4000-8000-000000000002',
      hoursAgo: 26,
    },
    {
      id: '5b2f8a40-4444-4aaa-8bbb-000000000004',
      pickupAddress: '654 5th Ave, New York, NY',
      pickupLatitude: 40.758,
      pickupLongitude: -73.9776,
      dropoffAddress: '222 Central Park W, NY',
      dropoffLatitude: 40.7804,
      dropoffLongitude: -73.9718,
      packageType: 'FOOD',
      packageWeight: 0.8,
      status: 'DELIVERED',
      driverId: 'd1000000-0000-4000-8000-000000000001',
      hoursAgo: 50,
    },
    {
      id: '9e6c1d70-5555-4aaa-8bbb-000000000005',
      pickupAddress: '1600 Broadway, New York, NY',
      pickupLatitude: 40.7599,
      pickupLongitude: -73.9847,
      dropoffAddress: '1600 Broadway, New York, NY',
      dropoffLatitude: 40.7599,
      dropoffLongitude: -73.9847,
      packageType: 'MEDICAL',
      packageWeight: 0.3,
      status: 'CANCELLED',
      driverId: null,
      hoursAgo: 72,
    },
    {
      id: '2a8b4c90-6666-4aaa-8bbb-000000000006',
      pickupAddress: '10 Hudson Yards, New York, NY',
      pickupLatitude: 40.7539,
      pickupLongitude: -74.0021,
      dropoffAddress: '30 Rockefeller Plaza, New York, NY',
      dropoffLatitude: 40.7591,
      dropoffLongitude: -73.9787,
      packageType: 'CLOTHING',
      packageWeight: 3.1,
      status: 'ASSIGNED',
      driverId: 'd1000000-0000-4000-8000-000000000003',
      hoursAgo: 4,
    },
    {
      id: '4e9a1f20-7777-4aaa-8bbb-000000000007',
      pickupAddress: '88 Lexington Ave, New York, NY',
      pickupLatitude: 40.7411,
      pickupLongitude: -73.9823,
      dropoffAddress: '1 World Trade Center, New York, NY',
      dropoffLatitude: 40.7127,
      dropoffLongitude: -74.0134,
      packageType: 'FRAGILE',
      packageWeight: 1.6,
      status: 'DELIVERED',
      driverId: 'd1000000-0000-4000-8000-000000000002',
      hoursAgo: 96,
    },
    {
      id: '7b3c5d80-8888-4aaa-8bbb-000000000008',
      pickupAddress: '25 Broadway, New York, NY',
      pickupLatitude: 40.7056,
      pickupLongitude: -74.0136,
      dropoffAddress: '350 5th Ave, New York, NY',
      dropoffLatitude: 40.7484,
      dropoffLongitude: -73.9857,
      packageType: 'OTHER',
      packageWeight: 5,
      status: 'CANCELLED',
      driverId: null,
      hoursAgo: 120,
    },
  ];

  return samples.map(({ hoursAgo: age, ...sample }) => {
    const createdAt = hoursAgo(age);
    return {
      ...sample,
      customerId: DEMO_CUSTOMER_ID,
      createdAt,
      updatedAt: statusUpdatedAt(sample.status, age),
    };
  });
}

function statusUpdatedAt(status: DeliveryStatus, ageHours: number): string {
  const remaining =
    status === 'DELIVERED' || status === 'CANCELLED'
      ? Math.max(0.2, ageHours * 0.35)
      : Math.max(0.1, ageHours * 0.25);
  return hoursAgo(remaining);
}

function readStored(): Delivery[] | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Delivery[];
    if (!Array.isArray(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveDemoDeliveries(deliveries: Delivery[]): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(deliveries));
  } catch {
    // Storage can be unavailable (private mode). Demo data then lives in memory only.
  }
}

export function loadDemoDeliveries(): Delivery[] {
  const stored = readStored();
  if (stored) return stored;
  const defaults = buildDefaults();
  saveDemoDeliveries(defaults);
  return defaults;
}

export function addDemoDelivery(delivery: Delivery): void {
  saveDemoDeliveries([delivery, ...loadDemoDeliveries()]);
}

export function updateDemoDeliveryStatus(id: string, status: DeliveryStatus): void {
  const next = loadDemoDeliveries().map((delivery) =>
    delivery.id === id
      ? { ...delivery, status, updatedAt: new Date().toISOString() }
      : delivery
  );
  saveDemoDeliveries(next);
}

export function getDemoDelivery(id: string): Delivery | null {
  return loadDemoDeliveries().find((delivery) => delivery.id === id) ?? null;
}

export const DEMO_CUSTOMER_ID_VALUE = DEMO_CUSTOMER_ID;

# DeliveryHub Event Catalog

## Event Envelope Schema

All events follow a consistent envelope format:

```json
{
  "eventId": "uuid-string",
  "eventType": "DeliveryCreated|DriverAssigned|...",
  "version": 1,
  "occurredAt": "ISO-8601-timestamp",
  "aggregateId": "delivery-uuid",
  "correlationId": "uuid-string (optional)",
  "causationId": "uuid-string (optional)",
  "payload": { ... event-specific data }
}
```

## Field Definitions

| Field | Type | Description |
|-------|------|-------------|
| `eventId` | string (UUID) | Unique identifier for this event instance |
| `eventType` | string | Type of event (e.g., "DeliveryCreated") |
| `version` | int | Schema version number for backward compatibility |
| `occurredAt` | string (ISO-8601) | Timestamp when the event occurred |
| `aggregateId` | string (UUID) | Identifier of the aggregate root (e.g., Delivery ID) |
| `correlationId` | string (UUID) | Identifier linking related events across services |
| `causationId` | string (UUID) | Identifier of the event that caused this event (for causality tracking) |
| `payload` | object | Event-specific business data |

## Topic Catalog

| Topic Name | Producer | Consumer | Consumer Group | Partition Key | Event Schema | Schema Version | Retry Policy | DLQ Topic |
|------------|----------|----------|----------------|---------------|--------------|----------------|--------------|-----------|
| `delivery.created` | Order Service | Dispatch Service, AI Service | order-service-group, ai-service-group | aggregateId | DeliveryCreatedEvent | v1 | 5 attempts with exponential backoff | delivery.created.dlq |
| `delivery.driver.assigned` | Order Service | Dispatch Service | dispatch-service-group | deliveryId | DriverAssignedEvent | v1 | N/A (idempotent) | delivery.driver.assigned.dlq |
| `delivery.picked_up` | Order Service | (Internal) | - | deliveryId | PickupEvent | v1 | N/A | - |
| `delivery.started` | Order Service | (Internal) | - | deliveryId | StartEvent | v1 | N/A | - |
| `delivery.completed` | Order Service | (Internal) | - | deliveryId | CompleteEvent | v1 | N/A | - |
| `delivery.cancelled` | Order Service | Driver Service, Dispatch Service | driver-service-group, dispatch-service-group | aggregateId | CancelEvent | v1 | N/A | - |
| `driver.location.updated` | Driver Service | Dispatch Service, AI Service | dispatch-service-group | driverId | DriverLocationUpdatedEvent | v1 | 3 attempts | driver.location.updated.dlq |

## Event Schemas

### DeliveryCreatedEvent

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| eventId | string (UUID) | Yes | Unique event ID |
| eventType | string | Yes | "DeliveryCreated" |
| version | int | Yes | Schema version (1) |
| occurredAt | string (ISO-8601) | Yes | Event occurrence timestamp |
| aggregateId | string (UUID) | Yes | Delivery ID |
| correlationId | string (UUID) | Optional | Links to downstream processing |
| causationId | string (UUID) | Optional | ID of event that caused this |
| payload.object | string | Yes | "delivery" |
| payload.deliveryId | string (UUID) | Yes | Delivery identifier |
| payload.customerId | string (UUID) | Yes | Customer identifier |
| payload.pickupAddress | string | Yes | Pickup address |
| payload.pickupLatitude | float64 | Yes | Pickup latitude |
| payload.pickupLongitude | float64 | Yes | Pickup longitude |
| payload.dropoffAddress | string | Yes | dropoff address |
| payload.dropoffLatitude | float64 | Yes | dropoff latitude |
| payload.dropoffLongitude | float64 | Yes | dropoff longitude |
| payload.packageType | string | Yes | BICYCLE/MOTORCYCLE/CAR/VAN/TRUCK |
| payload.packageWeight | float64 | Yes | Package weight in kg |
| payload.createdAt | string (ISO-8601) | Yes | When delivery was created |

### DriverAssignedEvent

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| eventId | string (UUID) | Yes | Unique event ID |
| eventType | string | Yes | "DriverAssigned" |
| version | int | Yes | Schema version (1) |
| occurredAt | string (ISO-8601) | Yes | Event occurrence timestamp |
| aggregateId | string (UUID) | Yes | Delivery ID |
| payload.driverId | string (UUID) | Yes | Assigned driver ID |
| payload.driverName | string | Yes | Driver name |
| payload.driverPhone | string | Yes | Driver phone |
| payload.vehicleType | string | Yes | BICYCLE/MOTORCYCLE/CAR/VAN/TRUCK |
| payload.licensePlate | string | Yes | Vehicle license plate |
| payload.deliveryId | string (UUID) | Yes | Associated delivery ID |
| payload.assignedAt | string (ISO-8601) | Yes | When driver was assigned |

### DriverLocationUpdatedEvent

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| eventId | string (UUID) | Yes | Unique event ID |
| eventType | string | Yes | "DriverLocationUpdated" |
| version | int | Yes | Schema version (1) |
| occurredAt | string (ISO-8601) | Yes | Event occurrence timestamp |
| aggregateId | string (UUID) | Yes | Driver ID |
| payload.driverId | string (UUID) | Yes | Driver ID |
| payload.latitude | float64 | Yes | Current latitude |
| payload.longitude | float64 | Yes | Current longitude |
| payload.speed | float64 | Optional | Current speed (m/s) |
| payload.heading | float64 | Optional | Current heading (degrees) |
| payload.accuracy | float64 | Optional | GPS accuracy |

## Order Service Outbox Pattern

### Atomic Save Flow

1. **Begin transaction**
2. **Save delivery record** to PostgreSQL `deliveries` table
3. **Save outbox record** to PostgreSQL `outbox` table with status="PENDING"
4. **Commit transaction** (both delivery and outbox are committed together)
5. **Background worker** reads PENDING outbox records
6. **Publish to Kafka** (with acknowledgment tracking)
7. **Update outbox status** to "PUBLISHED" + set `publishedAt` timestamp
8. **Commit transaction** (or use separate idempotency mechanism)

### Key Guarantees

- **Atomicity**: Delivery and outbox records are saved in the same database transaction
- **No data loss**: If process crashes between steps 3 and 6, the outbox record remains PENDING and will be reprocessed
- **No duplicate publishing**: Idempotent consumer handling + outbox status tracking
- **Ordering**: Outbox records are processed in database insertion order (using ID or createdAt)

### Outbox Table Schema

```sql
CREATE TABLE outbox (
    id SERIAL PRIMARY KEY,
    aggregate_id UUID NOT NULL,
    event_type VARCHAR(50) NOT NULL,
    payload JSONB NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    published_at TIMESTAMP,
    attempts INT NOT NULL DEFAULT 0,
    max_attempts INT NOT NULL DEFAULT 5
);
```

### Consumer Workflow

1. **Select** outbox record with `status='PENDING'` and `attempts < max_attempts` ordered by `created_at`
2. **Lock** the record (using `SELECT ... FOR UPDATE` or optimistic locking)
3. **Publish** to Kafka
4. **Update** record: `status='PUBLISHED'`, `publishedAt=NOW()`, `attempts=attempts+1`
5. **Commit** transaction
6. **If publish fails**: Record error, increment attempts, keep status='PENDING' for retry

### Dead Letter Queue

- **Maximum retry attempts**: 5 (configurable)
- **Exponential backoff**: 1s, 2s, 4s, 8s, 16s between retries
- **Permanent vs temporary failure classification**:
  - Temporary (transient): Network errors, Kafka not available → retry
  - Permanent (serialization, schema violation) → send to DLQ immediately
- **DLQ record schema**: Includes original event, error message, retry count, failure type
- **Controlled administrative replay**: Admin can re-process DLQ entries after fixing the root cause
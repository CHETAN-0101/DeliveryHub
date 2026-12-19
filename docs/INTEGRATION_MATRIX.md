# DeliveryHub Integration Matrix

## Service-to-Service Communication Overview

| From → To | Protocol | Topic/Endpoint | Direction | Notes |
|-----------|----------|----------------|-----------|-------|
| API Gateway → Keycloak | OAuth2 / JWT | Authorization | Inbound | Token validation |
| API Gateway → Order Service | HTTP REST | /api/v1/deliveries/* | Outbound | Protected by auth |
| API Gateway → Driver Service | HTTP REST | /api/v1/drivers/* | Outbound | Protected by auth |
| API Gateway → Dispatch Service | HTTP REST | /api/v1/dispatch/* | Outbound | Protected by auth |
| API Gateway → Notification Service | HTTP REST | /api/v1/notifications/* | Outbound | Protected by auth |
| API Gateway → AI Service | HTTP REST | /api/v1/ai/* | Outbound | Protected by auth |
| Order Service → PostgreSQL | JDBC | deliveries, driver_status_history | Outbound | Transactional |
| Driver Service → PostgreSQL | JDBC | drivers, driver_locations, driver_status_history | Outbound | Transactional |
| Driver Service → Redis | Redis GEO | drivers:geo, driver:status:, driver:location:* | Outbound | Location tracking |
| Driver Service → Kafka | Kafka Producer | driver.location.updated | Outbound | Location events |
| Driver Service → Eureka | HTTP | Service registration | Outbound | Service discovery |
| Dispatch Service → Kafka | Kafka Consumer | delivery.created, delivery.cancelled | Inbound | Event processing |
| Dispatch Service → Kafka | Kafka Publisher | DriverAssigned, DeadLetter | Outbound | Event publishing |
| Dispatch Service → Redis | Redis | event:processed:, saga:, assignment:* | Outbound | State tracking |
| Dispatch Service → Driver Service | gRPC | FindNearbyDrivers, ReserveDriver, GetDriver, UpdateDriverStatus, UpdateDriverLocation | Outbound | Driver management |
| Order Service → Kafka | Kafka Producer | delivery.created, delivery.driver.assigned, delivery.picked_up, delivery.started, delivery.completed, delivery.cancelled | Outbound | Order events |
| Order Service → PostgreSQL | JDBC | outbox table | Outbound | Transactional outbox |
| Notification Service → Kafka | Kafka Consumer | DriverAssigned, delivery.* | Inbound | Notification events |
| Notification Service → PostgreSQL | JDBC | notifications table | Outbound | Notification storage |
| AI Service → Kafka | Kafka Consumer | delivery.* (as needed) | Inbound | AI processing |
| AI Service → gRPC | gRPC | (defined in proto) | Outbound | Potential backend calls |
| Kafka → Dispatch Service | Kafka Consumer | delivery.created, delivery.driver.assigned, etc. | Inbound | Dispatch processing |
| Kafka → Order Service | Kafka Consumer | delivery.* topics | Inbound | Order processing |
| Kafka → Notification Service | Kafka Consumer | DriverAssigned, delivery.* | Inbound | Notification triggering |

## Kafka Topic Catalog

| Topic Name | Producer | Consumer | Consumer Group | Partition Key | Event Schema | Schema Version | Retry Policy | DLQ Handling |
|------------|----------|----------|----------------|---------------|--------------|----------------|--------------|--------------|
| delivery.created | Order Service | Dispatch Service, AI Service | order-service-group, ai-service-group | aggregateId | DeliveryCreatedEvent | v1 | 5 attempts with exponential backoff | DLQ topic: delivery.created.dlq |
| delivery.driver.assigned | Order Service | Dispatch Service | dispatch-service-group | deliveryId | DriverAssignedEvent | v1 | N/A (idempotent consumer) | DLQ topic: delivery.driver.assigned.dlq |
| delivery.picked_up | Order Service | Dispatch Service | dispatch-service-group | deliveryId | PickupEvent | v1 | N/A | DLQ |
| delivery.started | Order Service | Dispatch Service | dispatch-service-group | deliveryId | StartEvent | v1 | N/A | DLQ |
| delivery.completed | Order Service | Dispatch Service | dispatch-service-group | deliveryId | CompleteEvent | v1 | N/A | DLQ |
| delivery.cancelled | Order Service | Driver Service, Dispatch Service | driver-service-group, dispatch-service-group | aggregateId | CancelEvent | v1 | N/A | DLQ |
| driver.location.updated | Driver Service | Dispatch Service, AI Service | dispatch-service-group | driverId | DriverLocationUpdatedEvent | v1 | 3 attempts | DLQ topic: driver.location.updated.dlq |

## gRPC Service Contracts

| Service | Method | Request | Response | Notes |
|---------|--------|---------|----------|-------|
| Driver Service (gRPC) | FindNearbyDrivers | lat, lon, maxDistance, count | List<Driver> | Used by Dispatch Service |
| Driver Service (gRPC) | ReserveDriver | driverID, deliveryID | success, message | Atomic reservation |
| Driver Service (gRPC) | GetDriver | driverID | Driver details | Used by Dispatch Service |
| Driver Service (gRPC) | UpdateDriverStatus | driverID, newStatus | success, message | Status transition |
| Driver Service (gRPC) | UpdateDriverLocation | driverID, lat, lon, accuracy, heading, speed | success, message | Location update |
| Dispatch Service (gRPC) | (None currently - direct Kafka consumption) | - | - | Dispatch consumes from Kafka directly |

## Database Integration

| Service | Database | Key Tables | Integration Notes |
|---------|----------|------------|-------------------|
| Order Service | PostgreSQL (order_db) | deliveries, idempotency_records | Outbox pattern for Kafka publishing |
| Driver Service | PostgreSQL (driver_db) | drivers, driver_locations, driver_status_history | Redis GEO for location search |
| Dispatch Service | Redis (transient) | event:processed:, saga:, assignment:*, dispatch:stats | No direct DB - relies on Redis state |
| Notification Service | PostgreSQL (notification_db) | notifications, notification_history | Kafka-driven event processing |

## External Integrations

| Integration | Protocol | Details |
|-------------|----------|---------|
| Keycloak | OAuth2/OpenID Connect | Authentication and authorization |
| Eureka | HTTP/XML | Service discovery |
| Kafka | TCP | Event streaming |
| PostgreSQL | JDBC | Relational data |
| Redis | TCP | Caching and GEO operations |
| OpenTelemetry | OTLP | Tracing |
| Prometheus | HTTP | Metrics |
| Grafana | HTTP | Visualization |
| Jaeger | HTTP | Distributed tracing |

## Data Flow: Delivery Creation → Driver Assignment

1. Customer creates delivery → Order Service saves to PostgreSQL + Outbox record
2. Outbox Publisher reads record → Publishes to Kafka `delivery.created`
3. Dispatch Service consumes `delivery.created` from Kafka
4. Dispatch finds nearby drivers via Driver Service gRPC → Redis GEO search
5. Dispatch reserves driver via Redis SETNX + Driver Service gRPC ReserveDriver
6. Dispatch publishes `DriverAssigned` to Kafka
7. Order Service consumer (or AI Service) picks up `DriverAssigned`
8. Driver receives assignment via app, updates status to RESERVED
9. Driver marks PICKED_UP → Order Service updates delivery status
10. Driver starts transit → Order Service updates status to IN_TRANSIT
11. Driver completes delivery → Order Service updates status to DELIVERED
12. Notification Service consumes events and sends alerts
# DeliveryHub - AI-Powered Delivery Management Platform

A production-style microservices reference application demonstrating distributed systems patterns, event-driven architecture, and cloud-native practices. Built for system design interviews and backend engineering showcases.

## Architecture Overview

```
┌─────────────┐     ┌──────────────┐     ┌─────────────┐
│   Client    │────▶│ API Gateway  │────▶│  Services   │
└─────────────┘     │   (Go)       │     │             │
                    └──────┬───────┘     └──────┬──────┘
                           │                    │
                    ┌──────▼──────┐     ┌──────▼──────┐
                    │   Kafka     │     │   Redis     │
                    │  (Events)   │     │ (Locations) │
                    └──────┬──────┘     └─────────────┘
                           │
              ┌────────────┼────────────┐
              ▼            ▼            ▼
         ┌─────────┐ ┌──────────┐ ┌────────────┐
         │ Order   │ │Dispatch  │ │ Notification│
         │ Service │ │ Service  │ │  Service   │
         │ (Java)  │ │  (Go)    │ │   (Java)   │
         └────┬────┘ └────┬─────┘ └─────┬──────┘
              │           │             │
              ▼           ▼             ▼
         ┌─────────┐ ┌──────────┐ ┌────────────┐
         │PostgreSQL│ │PostgreSQL│ │PostgreSQL  │
         │(order_db)│ │(driver_db)│ │(notif_db)  │
         └─────────┘ └──────────┘ └────────────┘
```

## Services

| Service | Language | Purpose |
|---------|----------|---------|
| **api-gateway** | Go | JWT validation, routing, rate limiting, observability |
| **order-service** | Java/Spring Boot | Delivery CRUD, state machine, outbox pattern |
| **driver-service** | Go | Driver management, Redis geo-location, gRPC |
| **dispatch-service** | Go | Driver assignment, saga orchestration |
| **notification-service** | Java/Spring Boot | Multi-channel notifications, retry logic |
| **ai-service** | Go | ETA prediction, risk analysis, AI assistant |

## Technology Stack

- **Languages**: Java 21, Go 1.26
- **Frameworks**: Spring Boot 3.2, Standard Library (Go)
- **Databases**: PostgreSQL 16 (per-service)
- **Messaging**: Apache Kafka 3.6 (KRaft mode)
- **Cache**: Redis 7 (Geo + Pub/Sub)
- **Auth**: Keycloak 24 (OIDC/JWT)
- **Observability**: OpenTelemetry, Prometheus, Grafana, Jaeger
- **Infrastructure**: Docker, Docker Compose, Kubernetes
- **CI/CD**: GitHub Actions

## Key Patterns Implemented

- **Event-Driven Architecture**: Kafka for async communication
- **Outbox Pattern**: Reliable event publishing with PostgreSQL
- **Saga Pattern**: Orchestrated delivery workflow
- **Idempotency**: Safe retries with `Idempotency-Key` header
- **Optimistic Locking**: Version column for concurrency control
- **Circuit Breaker**: Resilience4j (Java), custom (Go)
- **Distributed Tracing**: OpenTelemetry across all services
- **Database-per-Service**: Zero shared databases

## Quick Start

### Local development

Use Docker with Compose 2.20+ and Node.js 22.12+ with npm. Docker builds the Go and Java services. Run these commands from the repository root.

```bash
# Keep your existing local configuration if you have one.
cp -n .env.example .env
docker compose up --build --wait
docker compose ps
curl -fsS http://localhost:8080/health
```

The first build downloads Go and Maven dependencies. If you copied an older environment template, compare it with `.env.example`. Container connections use `keycloak:8080`, `kafka:9092`, `redis` and `otel-collector:4317` on the Compose network.

```bash
cd frontend
npm ci
npm run dev
```

Open http://localhost:3001 and sign in with the local customer account (`customer1` / `password`). For offline use, start only the frontend and choose Quick Demo Access. Demo access skips Keycloak and dashboard health polling.

Local Compose uses mock notifications for channels without credentials. Leave the provider credentials blank for local testing. The AI service runs with a mock provider when no Cerebras key is set.

Stop Vite with Ctrl+C. From either the root or `frontend/`, run `docker compose logs --tail 100` to diagnose startup or `docker compose down` to stop the stack and keep its volumes. The included credentials are for local development only.

### Address lookup

Type at least three characters and select a suggestion for each stop. Check the pin on OpenStreetMap before booking. Address searches go to [Photon](https://github.com/komoot/photon) after a short pause, including in demo mode. For offline or private entry, choose **Enter coordinates manually** before typing. For production or higher traffic, set `VITE_PHOTON_URL` in `frontend/.env` to a Photon-compatible search endpoint and restart Vite.

### Access Points

| Service | URL |
|---------|-----|
| React frontend | http://localhost:3001 |
| API Gateway | http://localhost:8080/health |
| Order Service API | http://localhost:8081/api/v1/deliveries |
| Driver Service API | http://localhost:8082/api/v1/drivers |
| Dispatch Service | http://localhost:8083 |
| Notification Service | http://localhost:8084/api/v1/notifications |
| AI Service | http://localhost:8085/api/v1/ai |
| Keycloak Admin | http://localhost:8090/admin |
| Grafana | http://localhost:3000 (admin/admin) |
| Prometheus | http://localhost:9090 |
| Jaeger | http://localhost:16686 |

### API Documentation

OpenAPI/Swagger UI available at:
- Gateway: http://localhost:8080/api/docs
- Order Service: http://localhost:8081/api/docs
- Driver Service: http://localhost:8082/api/docs
- Notification Service: http://localhost:8084/api/docs
- AI Service: http://localhost:8085/api/docs

## Demo Workflow

```bash
# 1. Get token from Keycloak
TOKEN=$(curl -s -X POST http://localhost:3001/realms/deliveryhub/protocol/openid-connect/token \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "grant_type=password&client_id=delivery-web&username=admin1&password=admin123" | jq -r .access_token)

# 2. Create a driver
curl -X POST http://localhost:8080/api/v1/drivers \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name": "John Driver", "phone": "+1234567890", "vehicleType": "MOTORCYCLE"}'

# 3. Set driver available and location
curl -X PATCH http://localhost:8080/api/v1/drivers/{driverId}/status \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"status": "AVAILABLE"}'

curl -X POST http://localhost:8080/api/v1/drivers/{driverId}/location \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"latitude": 40.7128, "longitude": -74.0060}'

# 4. Create a delivery
curl -X POST http://localhost:8080/api/v1/deliveries \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: demo-delivery-001" \
  -d '{
    "pickupAddress": "123 Main St, New York, NY",
    "pickupLatitude": 40.7128,
    "pickupLongitude": -74.0060,
    "dropoffAddress": "456 Broadway, New York, NY",
    "dropoffLatitude": 40.7589,
    "dropoffLongitude": -73.9851,
    "packageType": "DOCUMENTS",
    "packageWeight": 0.5
  }'

# 5. Watch the event flow in Grafana/Jaeger
# 6. Check AI ETA prediction
curl -X GET http://localhost:8080/api/v1/ai/deliveries/{deliveryId}/eta \
  -H "Authorization: Bearer $TOKEN"
```

## Testing

```bash
# Run all tests
make test

# Run integration tests (requires Docker)
make test-integration

# Run end-to-end test
make test-e2e
```

## Kubernetes Deployment

```bash
# Apply manifests
kubectl apply -f infra/kubernetes/

# Check status
kubectl get pods -n deliveryhub
```

## Documentation

- [Architecture](docs/architecture.md)
- [API Reference](docs/api.md)
- [Event Catalog](docs/event-catalog.md)
- [Security Model](docs/security.md)
- [Local Development](docs/local-development.md)
- [Interview Guide](docs/interview-guide.md)
- [ADRs](docs/decisions/)

## Project Structure

```
deliveryhub/
├── services/
│   ├── api-gateway/          # Go - Gateway, auth, rate limiting
│   ├── order-service/        # Java - Delivery management, outbox
│   ├── driver-service/       # Go - Drivers, Redis geo, gRPC
│   ├── dispatch-service/     # Go - Assignment, saga orchestration
│   ├── notification-service/ # Java - Multi-channel notifications
│   └── ai-service/           # Go - ETA, risk, AI assistant
├── contracts/
│   ├── openapi/              # OpenAPI specs
│   ├── proto/                # gRPC definitions
│   └── events/               # Kafka event schemas
├── infra/
│   ├── docker-compose/       # Local development stack
│   ├── kubernetes/           # K8s manifests
│   ├── prometheus/           # Prometheus config
│   ├── grafana/              # Dashboards
│   ├── otel/                 # OpenTelemetry collector
│   └── keycloak/             # Realm configuration
├── scripts/                  # Utility scripts
├── docs/                     # Documentation
├── .github/workflows/        # CI/CD pipelines
├── Makefile                  # Build automation
├── .env.example              # Environment template
└── README.md                 # This file
```

## License

MIT License - See LICENSE file for details.
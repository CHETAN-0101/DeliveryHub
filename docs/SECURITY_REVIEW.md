# DeliveryHub Security Review

## Critical Security Issues (P0)

### 1. Default Credentials in Eureka Client
- **File**: `services/go-common/eureka/types.go`, line 123
- **Issue**: Default username `admin` and password `admin` are embedded in `DefaultClientConfig()`
- **Risk**: Anybody with access to the code can authenticate to Eureka server
- **Remediation**: Remove hardcoded credentials; require environment variables or config file

### 2. Default Credentials in Docker Compose
- **File**: `infra/docker-compose/docker-compose.yml`, lines 14-15, 286-289, 337-339, 382-393, 446-447
- **Issue**: 
  - Eureka: `EUREKA_USER:${EUREKA_USER:-admin}`, `EUREKA_PASSWORD:${EUREKA_PASSWORD:-admin}`
  - Keycloak: `KEYCLOAK_ADMIN_USER:${KEYCLOAK_ADMIN_USER:-admin}`, `KEYCLOAK_ADMIN_PASSWORD:${KEYCLOAK_ADMIN_PASSWORD:-admin}`
  - All services repeat EUREKA_USERNAME/PASSWORD defaults
- **Risk**: Production deployments with default credentials
- **Remediation**: Remove all default values; make credentials mandatory environment variables

### 3. Internal Service Ports Exposed via Docker Compose
- **File**: `infra/docker-compose/docker-compose.yml`, port mappings
- **Issue**: 
  - Driver service: `9096:9096` (gRPC port)
  - Dispatch service: `9097:9097` (gRPC port)
  - AI service: `9098:9098` (gRPC port)
- **Risk**: External entities can connect to internal gRPC services
- **Remediation**: Remove host port mappings; only expose required ports

### 4. API Gateway: Broad Role Permissions
- **File**: `services/api-gateway/cmd/gateway/main.go`, line 152
- **Issue**: `drivers.Use(authMiddleware.RequireRoles("driver", "dispatcher", "admin", "customer"))` grants customer role access to driver management
- **Risk**: Customers can potentially access driver management endpoints
- **Remediation**: Replace with endpoint-specific authorization checks

### 5. API Gateway: Permissive CORS Configuration
- **File**: `services/api-gateway/internal/middleware/middleware.go`, lines 290-309
- **Issue**: CORS allows all origins (`*`): `c.Header("Access-Control-Allow-Origin", origin)`
- **Risk**: Cross-site request forgery and unauthorized cross-origin access
- **Remediation**: Configure explicit allowlist of trusted origins

### 6. Notification Service: Empty JWT Validator
- **File**: `services/notification-service/src/main/java/com/deliveryhub/notification/security/SecurityConfig.java`, line 26
- **Issue**: `oauth2 -> jwt(jwt -> {})` - no JWT validation configured
- **Risk**: No authentication on notification endpoints
- **Remediation**: Configure proper JWT signature validation with JWKS

### 7. Order Service: Empty JWT Validator
- **File**: `services/order-service/src/main/java/com/deliveryhub/order/security/SecurityConfig.java`, line 26
- **Same issue as Notification Service**

## Reliability Security Issues (P1)

### 8. Keycloak: Access Token Expiration
- **Realm config**: `accessTokenLifespan: 3600` (1 hour)
- **Risk**: Long-lived tokens increase window of abuse if compromised
- **Remediation**: Reduce to 15-30 minutes with refresh token rotation

### 9. Keycloak: Refresh Token Handling
- **Realm config**: `offlineSessionIdleTimeout: 2592000` (30 days)
- **Risk**: Refresh tokens remain valid for extended periods
- **Remediation**: Shorten offline session TTL, implement refresh token rotation

### 10. Safe Public Key Caching
- **File**: `services/api-gateway/internal/middleware/middleware.go`, lines 166-214
- **Issue**: JWKS caching has potential race conditions with cacheMutex
- **Risk**: Stale keys or cache corruption under concurrent access
- **Remediation**: Ensure proper double-checked locking, add key rotation handling

### 11. Secret Management
- **File**: Throughout the codebase
- **Issue**: 
  - Kafka CLUSTER_ID hardcoded in docker-compose.yml
  - Keycloak realm export contains hardcoded user passwords
  - API Gateway config may contain client secrets
- **Risk**: Credentials leaked in version control
- **Remediation**: 
  - Create `.env.example` with placeholders
  - Exclude local `.env` files from Git
  - Use separate dev/prod configurations
  - Document credential rotation

### 12. Input Validation
- **File**: Multiple services
- **Risk**: Missing or insufficient input validation across endpoints
- **Remediation**: Implement parameterized queries, request body size limits, safe error messages

### 13. Rate Limiting
- **File**: `services/api-gateway/internal/ratelimit/ratelimit.go`
- **Issue**: Rate limiter uses user ID from JWT context; if JWT validation fails, falls back to IP
- **Risk**: Rate limiting can be bypassed by spoofing IPs
- **Remediation**: Ensure rate limiter runs after authentication, use Redis-backed limits for shared replicas

### 14. Database Query Safety
- **File**: Various Spring Boot repositories
- **Risk**: Verify all queries are parameterized (JPA/Hibernate typically handles this)
- **Remediation**: Audit JPQL and native queries for safety

### 15. Secure Transport Configuration
- **Risk**: gRPC and HTTP configurations may lack TLS in production
- **Remediation**: Configure mTLS for internal service-to-service communication

## Authorization Matrix (Recommended)

| Operation | Customer | Driver | Dispatcher | Admin |
|-----------|----------|--------|------------|-------|
| Create delivery | ✅ Own | ❌ | ✅ | ✅ |
| View delivery | Own | Assigned | ✅ | ✅ |
| Cancel delivery | Own, eligible | ❌ | ✅ | ✅ |
| Update driver location | ❌ | Own | ❌ | ✅ |
| Update driver availability | ❌ | Own | ✅ | ✅ |
| Assign driver | ❌ | ❌ | ✅ | ✅ |
| Mark picked up | ❌ | Assigned | ✅ | ✅ |
| Mark delivered | ❌ | Assigned | ✅ | ✅ |
| View notifications | Own | Own | Authorized | ✅ |
| View dispatch statistics | ❌ | ❌ | ✅ | ✅ |

## Test Coverage Recommendations

### Authorization Tests (using synthetic users)
- Missing authentication returns 401
- Expired authentication returns 401
- Invalid issuer or audience returns 401
- Insufficient role returns 403
- Customers cannot modify another customer's delivery
- Drivers cannot modify another driver's location
- Customers cannot perform administrative operations

### Security Tests
- JWT signature validation with invalid key
- Token expiration handling
- Role-based access control enforcement
- Input sanitization for injection attacks
- Rate limit enforcement under load
- CORS preflight handling

### Secret Management Tests
- `.env.example` contains only placeholders
- No real credentials in Git history
- Docker Compose has no default credential values
- Application logs contain no sensitive data
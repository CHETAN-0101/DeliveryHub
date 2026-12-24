# Build stage — context must be ../../services (parent of dispatch-service)
FROM golang:1.26-alpine AS builder

WORKDIR /workspace

# Copy go-common (local dependency)
COPY go-common/ ./go-common/

# Copy this service
COPY dispatch-service/ ./dispatch-service/

WORKDIR /workspace/dispatch-service

RUN --mount=type=cache,target=/go/pkg/mod go mod download

# Build with stripped debug info for smaller binary
RUN --mount=type=cache,target=/go/pkg/mod CGO_ENABLED=0 GOOS=linux go build \
    -ldflags='-w -s -extldflags "-static"' \
    -a -o dispatch-service ./cmd/dispatch

# Runtime stage — minimal Alpine
FROM alpine:3.19

WORKDIR /app

COPY --from=builder /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/

RUN addgroup -g 1000 -S appgroup && \
    adduser -u 1000 -S appuser -G appgroup

COPY --from=builder /workspace/dispatch-service/dispatch-service .

RUN chown appuser:appgroup /app/dispatch-service

USER appuser

EXPOSE 8083 9097

HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
    CMD wget -q --spider http://localhost:8083/health || exit 1

ENTRYPOINT ["./dispatch-service"]
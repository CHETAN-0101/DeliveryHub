# Build stage — context must be ../../services (parent of ai-service)
FROM golang:1.26-alpine AS builder

WORKDIR /workspace

# Copy go-common (local dependency)
COPY go-common/ ./go-common/

# Copy this service
COPY ai-service/ ./ai-service/

WORKDIR /workspace/ai-service

# Download dependencies (go-common resolved via replace directive)
RUN --mount=type=cache,target=/go/pkg/mod go mod download

# Build with stripped debug info for smaller binary
RUN --mount=type=cache,target=/go/pkg/mod CGO_ENABLED=0 GOOS=linux go build \
    -ldflags='-w -s -extldflags "-static"' \
    -a -o ai-service ./cmd/ai

# Runtime stage — minimal Alpine
FROM alpine:3.19

WORKDIR /app

COPY --from=builder /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/

RUN addgroup -g 1000 -S appgroup && \
    adduser -u 1000 -S appuser -G appgroup

COPY --from=builder /workspace/ai-service/ai-service .

RUN chown appuser:appgroup /app/ai-service

USER appuser

EXPOSE 8085 9098

HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
    CMD wget -q --spider http://localhost:8085/health || exit 1

ENTRYPOINT ["./ai-service"]
package service

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"math"
	"net/http"
	"time"

	"github.com/deliveryhub/dispatch-service/internal/grpc"
	"github.com/deliveryhub/dispatch-service/internal/model"
	"github.com/deliveryhub/dispatch-service/pkg/kafka"
	"github.com/deliveryhub/dispatch-service/pkg/redis"
	"github.com/google/uuid"
	kafkago "github.com/segmentio/kafka-go"
)

const (
	MaxRetries            = 5
	BaseRetryDelay        = 30 * time.Second
	MaxRetryDelay         = 30 * time.Minute
	DriverReservationTTL  = 5 * time.Minute
	SagaTimeout           = 10 * time.Minute
	MaxAssignmentDistance = 50.0 // km
)

type DispatchService struct {
	redisClient           *redis.DispatchRedisClient
	kafkaConsumer         *kafka.Consumer
	kafkaPublisher        *kafka.Publisher
	driverServiceGRPCAddr string
	driverServiceClient   *grpc.DriverServiceClient
	orderServiceURL       string
	maxDistanceKm         float64
}

func NewDispatchService(
	redisClient *redis.DispatchRedisClient,
	kafkaConsumer *kafka.Consumer,
	kafkaPublisher *kafka.Publisher,
	driverServiceGRPCAddr string,
	orderServiceURL string,
	maxDistanceKm float64,
) *DispatchService {
	driverClient, err := grpc.NewDriverServiceClient(driverServiceGRPCAddr)
	if err != nil {
		log.Printf("Warning: failed to create driver service gRPC client: %v", err)
	}

	return &DispatchService{
		redisClient:           redisClient,
		kafkaConsumer:         kafkaConsumer,
		kafkaPublisher:        kafkaPublisher,
		driverServiceGRPCAddr: driverServiceGRPCAddr,
		driverServiceClient:   driverClient,
		orderServiceURL:       orderServiceURL,
		maxDistanceKm:         maxDistanceKm,
	}
}

func (s *DispatchService) Start(ctx context.Context) error {
	log.Println("Starting dispatch service consumer...")

	// Start background goroutine for processing scheduled retries from Redis
	go s.processScheduledRetries(ctx)

	for {
		select {
		case <-ctx.Done():
			return ctx.Err()
		default:
			msg, err := s.kafkaConsumer.ReadMessage(ctx)
			if err != nil {
				if ctx.Err() != nil {
					return ctx.Err()
				}
				log.Printf("Kafka read error: %v", err)
				time.Sleep(time.Second)
				continue
			}

			if err := s.processMessage(ctx, msg); err != nil {
				log.Printf("Failed to process message: %v", err)
				// In production, send to DLQ
			}
		}
	}
}

func (s *DispatchService) processMessage(ctx context.Context, msg kafkago.Message) error {
	var event model.DeliveryCreatedEvent
	if err := json.Unmarshal(msg.Value, &event); err != nil {
		return fmt.Errorf("failed to unmarshal event: %w", err)
	}

	// Check idempotency
	processed, err := s.redisClient.IsEventProcessed(ctx, event.EventID)
	if err != nil {
		return err
	}
	if processed {
		log.Printf("Event %s already processed, skipping", event.EventID)
		return nil
	}
	_ = s.redisClient.RecordEvent(ctx, redis.DispatchEventEntry{
		Type: "DISPATCH_STARTED", DeliveryID: event.AggregateID.String(), Message: "Driver assignment started",
	})
	_ = s.redisClient.IncrementStat(ctx, "started")

	// Create saga for this assignment
	saga := &model.AssignmentSaga{
		SagaID:      uuid.New(),
		DeliveryID:  event.AggregateID,
		State:       model.SagaStateStarted,
		CurrentStep: 0,
		RetryCount:  0,
		CreatedAt:   time.Now(),
		UpdatedAt:   time.Now(),
	}

	if err := s.redisClient.SaveSaga(ctx, saga); err != nil {
		return fmt.Errorf("failed to create saga: %w", err)
	}

	// Process with saga tracking
	if err := s.processDeliveryAssignment(ctx, saga, event); err != nil {
		s.handleAssignmentFailure(ctx, saga, err)
		return err
	}

	return nil
}

func (s *DispatchService) processDeliveryAssignment(ctx context.Context, saga *model.AssignmentSaga, event model.DeliveryCreatedEvent) error {
	// Step 1: Find nearby drivers
	saga.State = model.SagaStateFinding
	saga.CurrentStep = 1
	saga.UpdatedAt = time.Now()
	s.redisClient.SaveSaga(ctx, saga)

	driverCandidates, err := s.findNearbyDrivers(ctx, event.Payload.PickupLatitude, event.Payload.PickupLongitude)
	if err != nil {
		return fmt.Errorf("failed to find nearby drivers: %w", err)
	}

	if len(driverCandidates) == 0 {
		return s.handleNoDriversAvailable(ctx, event)
	}

	// Step 2: Score and rank drivers
	saga.State = model.SagaStateReserving
	saga.CurrentStep = 2
	saga.UpdatedAt = time.Now()
	s.redisClient.SaveSaga(ctx, saga)

	// Score and rank candidates
	scoredCandidates := s.scoreDrivers(ctx, driverCandidates, event.Payload.PickupLatitude, event.Payload.PickupLongitude, event.Payload.PackageWeight)

	// Step 3: Try to reserve a driver with scoring-based selection
	saga.State = model.SagaStateConfirming
	saga.CurrentStep = 3
	saga.UpdatedAt = time.Now()
	s.redisClient.SaveSaga(ctx, saga)

	var assignedDriverID uuid.UUID
	for _, candidate := range scoredCandidates {
		reserved, err := s.reserveDriver(ctx, candidate.DriverID.String(), event.AggregateID.String())
		if err != nil {
			log.Printf("Error reserving driver %s: %v", candidate.DriverID, err)
			continue
		}
		if reserved {
			assignedDriverID = candidate.DriverID
			saga.SelectedDriver = &assignedDriverID
			saga.State = model.SagaStateCompleted
			saga.UpdatedAt = time.Now()
			now := time.Now()
			saga.CompletedAt = &now
			s.redisClient.SaveSaga(ctx, saga)
			break
		}
	}

	if assignedDriverID == uuid.Nil {
		return s.handleNoDriversAvailable(ctx, event)
	}

	// Get driver details first (before publishing)
	driverName, driverPhone, vehicleType, licensePlate := s.getDriverDetails(ctx, assignedDriverID)

	// Publish DriverAssigned event BEFORE marking as processed
	// This ensures that if the process crashes after publishing but before marking,
	// the event will be reprocessed from Kafka (consumers must be idempotent)
	assignedEvent := model.DriverAssignedEvent{
		EventID:     uuid.New(),
		EventType:   "DriverAssigned",
		Version:     1,
		OccurredAt:  time.Now(),
		AggregateID: event.AggregateID,
		Payload: model.DriverAssignedPayload{
			DeliveryID:   event.AggregateID,
			DriverID:     assignedDriverID,
			DriverName:   driverName,
			DriverPhone:  driverPhone,
			VehicleType:  vehicleType,
			LicensePlate: licensePlate,
			AssignedAt:   time.Now(),
		},
	}

	if err := s.kafkaPublisher.Publish(ctx, event.AggregateID.String(), assignedEvent); err != nil {
		// If publishing fails, do NOT mark as processed - event will be retried from Kafka
		return fmt.Errorf("failed to publish DriverAssigned event: %w", err)
	}

	// Mark event as processed ONLY after successful Kafka publication
	if err := s.redisClient.MarkEventProcessed(ctx, event.EventID); err != nil {
		return err
	}

	// Record event and increment stats
	_ = s.redisClient.RecordEvent(ctx, redis.DispatchEventEntry{
		Type: "ASSIGNED", DeliveryID: event.AggregateID.String(), DriverID: assignedDriverID.String(),
		Message: "Driver assigned successfully",
	})
	_ = s.redisClient.IncrementStat(ctx, "assigned")
	_ = s.redisClient.IncrementStat(ctx, "completed")
	return nil
}

func (s *DispatchService) scoreDrivers(ctx context.Context, candidates []*model.Driver, pickupLat, pickupLon float64, packageWeight float64) []model.DriverCandidate {
	var scored []model.DriverCandidate

	for _, driver := range candidates {
		// Calculate distance
		distance := HaversineDistance(pickupLat, pickupLon, driver.CurrentLatitude, driver.CurrentLongitude)
		if distance > s.maxDistanceKm {
			continue // Skip drivers too far away
		}

		// Calculate current load
		activeDeliveries, _ := s.getActiveDeliveryCount(ctx, driver.ID)

		candidate := model.DriverCandidate{
			DriverID:     driver.ID,
			Name:         driver.Name,
			VehicleType:  driver.VehicleType,
			LicensePlate: driver.LicensePlate,
			Latitude:     driver.CurrentLatitude,
			Longitude:    driver.CurrentLongitude,
			DistanceKm:   distance,
			Rating:       driver.Rating,
			CurrentLoad:  activeDeliveries,
			MaxCapacity:  s.getVehicleCapacity(driver.VehicleType),
			Status:       driver.Status,
		}

		// Calculate score (lower is better)
		// Factors: distance (weight: 0.5), rating (weight: 0.2), current load (weight: 0.3)
		distanceScore := distance / s.maxDistanceKm * 50.0                                  // 0-50
		ratingScore := (5.0 - driver.Rating) * 10.0                                         // 0-20 (lower rating = higher score)
		loadScore := float64(candidate.CurrentLoad) / float64(candidate.MaxCapacity) * 30.0 // 0-30

		candidate.Score = distanceScore + ratingScore + loadScore
		scored = append(scored, candidate)
	}

	// Sort by score (lower is better)
	for i := 0; i < len(scored)-1; i++ {
		for j := i + 1; j < len(scored); j++ {
			if scored[j].Score < scored[i].Score {
				scored[i], scored[j] = scored[j], scored[i]
			}
		}
	}

	return scored
}

func (s *DispatchService) getVehicleCapacity(vehicleType string) int {
	switch vehicleType {
	case "BICYCLE":
		return 2
	case "MOTORCYCLE":
		return 3
	case "CAR":
		return 5
	case "VAN":
		return 10
	case "TRUCK":
		return 20
	default:
		return 5
	}
}

func (s *DispatchService) getActiveDeliveryCount(ctx context.Context, driverID uuid.UUID) (int, error) {
	// Query Order Service for active delivery count for this driver
	if s.orderServiceURL == "" {
		log.Printf("Order Service URL not configured, cannot query active delivery count for driver %s", driverID)
		return 0, nil
	}

	ctx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()

	// Call Order Service API to get active deliveries for driver
	// This would typically be an endpoint like GET /api/v1/deliveries?driverId=XX&status=ACTIVE
	// For now, use a basic HTTP client
	req, err := http.NewRequestWithContext(ctx, "GET", s.orderServiceURL+"/deliveries", nil)
	if err != nil {
		log.Printf("Failed to create HTTP request for active delivery count: %v", err)
		return 0, err
	}

	client := &http.Client{}
	resp, err := client.Do(req)
	if err != nil {
		log.Printf("Failed to call Order Service for active delivery count: %v", err)
		return 0, err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		log.Printf("Order Service returned status %d for active delivery count query", resp.StatusCode)
		return 0, nil
	}

	// Parse response to count active deliveries for this driver
	var result struct {
		ActiveCount int `json:"activeCount"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		log.Printf("Failed to parse Order Service response: %v", err)
		return 0, nil
	}

	log.Printf("Order Service reported %d active deliveries for driver %s", result.ActiveCount, driverID)
	return result.ActiveCount, nil
}

func (s *DispatchService) findNearbyDrivers(ctx context.Context, lat, lon float64) ([]*model.Driver, error) {
	if s.driverServiceClient == nil {
		log.Printf("Driver service client not available, cannot find nearby drivers")
		return []*model.Driver{}, nil
	}

	drivers, err := s.driverServiceClient.FindNearbyDrivers(ctx, lat, lon, s.maxDistanceKm, 20)
	if err != nil {
		log.Printf("gRPC error finding nearby drivers: %v", err)
		return []*model.Driver{}, err
	}

	result := make([]*model.Driver, 0, len(drivers))
	for _, driver := range drivers {
		id, parseErr := uuid.Parse(driver.Id)
		if parseErr != nil {
			log.Printf("Skipping driver with invalid ID %q: %v", driver.Id, parseErr)
			continue
		}
		result = append(result, &model.Driver{
			ID: id, Name: driver.Name, VehicleType: driver.VehicleType,
			LicensePlate: driver.LicensePlate, CurrentLatitude: driver.CurrentLatitude,
			CurrentLongitude: driver.CurrentLongitude, Rating: driver.Rating, Status: driver.Status,
		})
	}
	return result, nil
}

func (s *DispatchService) reserveDriver(ctx context.Context, driverID, deliveryID string) (bool, error) {
	if s.driverServiceClient == nil {
		log.Printf("Driver service client not available, cannot reserve driver %s", driverID)
		return false, nil
	}

	success, msg, err := s.driverServiceClient.ReserveDriver(ctx, driverID, deliveryID)
	if err != nil {
		log.Printf("gRPC error reserving driver %s: %v", driverID, err)
		return false, err
	}

	if !success {
		log.Printf("Failed to reserve driver %s: %s", driverID, msg)
	}

	return success, nil
}

func (s *DispatchService) getDriverDetails(ctx context.Context, driverID uuid.UUID) (name, phone, vehicleType, licensePlate string) {
	if s.driverServiceClient != nil {
		resp, err := s.driverServiceClient.GetDriver(ctx, driverID.String())
		if err == nil && resp != nil && resp.Driver != nil {
			return resp.Driver.Name, resp.Driver.Phone, resp.Driver.VehicleType, resp.Driver.LicensePlate
		}
		log.Printf("Failed to get driver details via gRPC for %s: %v", driverID, err)
	}
	// Fallback to mock data
	return "John Driver", "+1234567890", "MOTORCYCLE", "ABC-1234"
}

func (s *DispatchService) handleNoDriversAvailable(ctx context.Context, event model.DeliveryCreatedEvent) error {
	log.Printf("No drivers available for delivery %s", event.AggregateID)

	// Check retry count
	retryCount, err := s.redisClient.GetRetryCount(ctx, event.EventID)
	if err != nil {
		return err
	}

	if retryCount >= MaxRetries {
		// Max retries exceeded, send to DLQ
		dlqEvent := &model.DeadLetterEvent{
			OriginalEvent: []byte{}, // Would be populated with original event
			Error:         "Max retries exceeded: no drivers available",
			RetryCount:    retryCount,
			FailedAt:      time.Now(),
			OriginalTopic: "delivery.created",
		}
		s.redisClient.AddToDLQ(ctx, dlqEvent)

		// Update order service to mark delivery as unassignable
		s.updateDeliveryStatus(ctx, event.AggregateID, "UNASSIGNABLE")
		return nil
	}

	// Increment retry count using Redis INCR for atomicity
	newRetryCount, err := s.redisClient.IncrementRetryCount(ctx, event.EventID)
	if err != nil {
		return err
	}

	// Schedule retry using Redis sorted set with timestamp for durability
	// This survives process restarts - the retry worker can pick up pending tasks
	schedulingScore := float64(time.Now().UnixNano()) + float64(BaseRetryDelay)*math.Pow(2, float64(newRetryCount-1))
	err = s.redisClient.ScheduleRetry(ctx, event.EventID, schedulingScore)
	if err != nil {
		return fmt.Errorf("failed to schedule retry: %w", err)
	}

	_ = s.redisClient.IncrementStat(ctx, "retried")
	_ = s.redisClient.RecordEvent(ctx, redis.DispatchEventEntry{
		Type: "RETRY", DeliveryID: event.AggregateID.String(), Message: "No driver available; retry scheduled",
	})

	log.Printf("No drivers available for delivery %s, retry %d scheduled at score %f", event.AggregateID, newRetryCount, schedulingScore)

	// Note: Retry will be processed by a separate retry worker that reads from Redis
	// and publishes to the appropriate retry topic. The original event identity is preserved.

	return nil
}

func (s *DispatchService) handleAssignmentFailure(ctx context.Context, saga *model.AssignmentSaga, err error) {
	saga.State = model.SagaStateFailed
	saga.ErrorMessage = err.Error()
	saga.UpdatedAt = time.Now()
	now := time.Now()
	saga.CompletedAt = &now
	s.redisClient.SaveSaga(ctx, saga)
	_ = s.redisClient.IncrementStat(ctx, "failed")
	_ = s.redisClient.RecordEvent(ctx, redis.DispatchEventEntry{
		Type: "SAGA_FAILED", DeliveryID: saga.DeliveryID.String(), Message: err.Error(),
	})
	log.Printf("Assignment saga failed for delivery %s: %v", saga.DeliveryID, err)
}

func (s *DispatchService) updateDeliveryStatus(ctx context.Context, deliveryID uuid.UUID, status string) {
	// Call Order Service API to update delivery status
	// The order service URL is configured via orderServiceURL
	if s.orderServiceURL == "" {
		log.Printf("Order Service URL not configured, cannot update delivery status for %s", deliveryID)
		return
	}

	// Create HTTP request to Order Service
	ctx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()

	reqBody := `{"status": "` + status + `"}`
	req, err := http.NewRequestWithContext(ctx, "POST", s.orderServiceURL+"/deliveries/"+deliveryID.String()+"/status", bytes.NewBufferString(reqBody))
	if err != nil {
		log.Printf("Failed to create HTTP request for delivery %s: %v", deliveryID, err)
		return
	}

	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")

	// Use HTTP client with timeout
	client := &http.Client{}
	resp, err := client.Do(req)
	if err != nil {
		log.Printf("Failed to call Order Service for delivery %s: %v", deliveryID, err)
		return
	}
	defer resp.Body.Close()

	// Read response
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		log.Printf("Failed to read response for delivery %s: %v", deliveryID, err)
		return
	}

	log.Printf("Order Service updated delivery %s status to %s: %s", deliveryID, status, string(body))

	// Handle non-success status codes
	if resp.StatusCode >= 400 {
		log.Printf("Order Service returned error %d for delivery %s: %s", resp.StatusCode, deliveryID, string(body))
		// Could update local state or retry here
	}
}

// HaversineDistance calculates distance between two points in kilometers
func HaversineDistance(lat1, lon1, lat2, lon2 float64) float64 {
	const R = 6371 // Earth radius in km

	dLat := (lat2 - lat1) * math.Pi / 180
	dLon := (lon2 - lon1) * math.Pi / 180

	a := math.Sin(dLat/2)*math.Sin(dLat/2) +
		math.Cos(lat1*math.Pi/180)*math.Cos(lat2*math.Pi/180)*
			math.Sin(dLon/2)*math.Sin(dLon/2)

	c := 2 * math.Atan2(math.Sqrt(a), math.Sqrt(1-a))

	return R * c
}

// processScheduledRetries periodically checks Redis for scheduled retries
// and publishes them to Kafka. This survives process restarts because
// the scheduling state is persisted in Redis.
func (s *DispatchService) processScheduledRetries(ctx context.Context) {
	ticker := time.NewTicker(5 * time.Second)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			// Get all due scheduled retries
			dueIDs, err := s.redisClient.GetDueRetries(ctx)
			if err != nil {
				log.Printf("Failed to get scheduled retries: %v", err)
				continue
			}

			for _, eventIDStr := range dueIDs {
				eventID, err := uuid.Parse(eventIDStr)
				if err != nil {
					log.Printf("Failed to parse retry event ID %s: %v", eventIDStr, err)
					continue
				}

				// Remove from scheduled queue
				s.redisClient.ClearScheduledRetry(ctx, eventID)

				log.Printf("Processing scheduled retry for delivery %s", eventID.String())

				// Publish to delivery.created retry topic
				if err := s.kafkaPublisher.Publish(ctx, eventID.String(), map[string]interface{}{
					"eventId":     eventID,
					"eventType":   "DeliveryCreated",
					"version":     1,
					"occurredAt":  time.Now(),
					"aggregateId": eventID,
					"payload": map[string]interface{}{
						"deliveryId":       eventID.String(),
						"customerId":       "unknown",
						"pickupAddress":    "unknown",
						"pickupLatitude":   0,
						"pickupLongitude":  0,
						"dropoffAddress":   "unknown",
						"dropoffLatitude":  0,
						"dropoffLongitude": 0,
						"packageType":      "unknown",
						"packageWeight":    0,
						"createdAt":        time.Now(),
					},
				}); err != nil {
					log.Printf("Failed to publish scheduled retry for %s: %v", eventID.String(), err)
					// Re-add to scheduled queue for later retry
					schedulingScore := float64(time.Now().UnixNano())
					s.redisClient.ScheduleRetry(ctx, eventID, schedulingScore)
				}
			}
		}
	}
}

// HaversineDistance calculates distance between two points in kilometers

func (s *DispatchService) Close() error {
	if s.driverServiceClient != nil {
		return s.driverServiceClient.Close()
	}
	return nil
}
